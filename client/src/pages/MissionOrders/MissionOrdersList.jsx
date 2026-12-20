import React, { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from 'react';
import useSWR from 'swr';
import { useSearchParams, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  getAllowedProvinces,
  getMofatishiyat,
  getMohafathat,
  formatProvincialDirectorate,
} from '../../utils/constants';
import MissionOrderService from '../../services/missionOrderService';
import LeavesFilterBar from '../Leaves/components/LeavesFilterBar';
import ConfirmModal from '../../components/ui/ConfirmModal';
import { useToast } from '../../components/ui/Toast';
import { refreshMissionOrders } from '../../utils/cacheManager';
import { DateText } from '../../utils/dateUtils';
import { formatEmployeeName } from '../../utils/employeeUtils';
import {
  FileCheck2,
  Printer,
  Eye,
  Pencil,
  Trash2,
  Lock,
  Car,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import RowActions from '../../components/common/RowActions';
import TableSkeletonRows, {
  computeSkeletonRowCount,
  TableRevalidatingBar,
} from '../../components/common/TableSkeletonRows';

const MissionOrderModal = lazy(() => import('./MissionOrderModal'));
const MissionOrderPrintModal = lazy(() => import('./MissionOrderPrintModal'));

const TRANSPORT_FILTER_OPTIONS = [
  'سيارة إدارية',
  'سيارة خاصة',
  'كل الوسائل',
  'النقل العمومي',
  'قطار',
  'طائرة',
];

export default function MissionOrdersList() {
  const { user, hasPermission } = useAuth();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const toast = useToast();

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [provinceFilter, setProvinceFilter] = useState('');
  const [directorateFilter, setDirectorateFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [transportFilter, setTransportFilter] = useState('');

  const initialSearch = searchParams.get('search')?.trim() || '';
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [search, setSearch] = useState(initialSearch);
  const searchDebounceRef = useRef(null);

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, []);

  const handleSearchChange = useCallback((e) => {
    const val = e.target.value;
    setSearchInput(val);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      const trimmed = val.trim();
      setSearch(trimmed);
      setPage(1);
    }, 300);
  }, []);

  const allowedProvinces = useMemo(() => getAllowedProvinces(user), [user]);
  const availableMofatishiyat = useMemo(
    () => (provinceFilter ? getMofatishiyat(provinceFilter) : []),
    [provinceFilter]
  );
  const availableMohafathat = useMemo(
    () => (provinceFilter ? getMohafathat(provinceFilter) : []),
    [provinceFilter]
  );

  const abortControllerRef = useRef(null);
  useEffect(() => () => abortControllerRef.current?.abort(), []);

  const fetchOrders = useCallback(
    async ([_url, p, l, q, prov, dir, yr, tr]) => {
      if (abortControllerRef.current) abortControllerRef.current.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      try {
        const result = await MissionOrderService.getAll(
          p,
          l,
          q,
          prov,
          dir,
          yr,
          tr,
          '',
          { signal: controller.signal }
        );
        if (!result.success) throw new Error('فشل جلب أوامر المهمة');
        return result;
      } finally {
        if (abortControllerRef.current === controller) abortControllerRef.current = null;
      }
    },
    []
  );

  const { data, isLoading, isValidating } = useSWR(
    [
      '/api/mission-orders',
      page,
      limit,
      search,
      provinceFilter,
      directorateFilter,
      yearFilter,
      transportFilter,
    ],
    fetchOrders,
    { revalidateOnFocus: false, keepPreviousData: true }
  );

  const orders = Array.isArray(data?.data) ? data.data : [];
  const meta = data?.meta || { total: 0, totalPages: 0, page: 1, years: [] };
  const showLoading = isLoading && !data;
  const isRefreshing = Boolean(data) && isValidating;

  const yearOptions = useMemo(
    () =>
      Array.from(
        new Set([
          new Date().getFullYear(),
          ...(Array.isArray(meta.years) ? meta.years : []),
          ...(yearFilter ? [Number(yearFilter)] : []),
        ])
      )
        .filter((y) => Number.isInteger(y) && y > 0)
        .sort((a, b) => b - a),
    [meta.years, yearFilter]
  );

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);
  const [previewOrder, setPreviewOrder] = useState(null);
  const [confirmDeleteState, setConfirmDeleteState] = useState({
    open: false,
    orderId: null,
    label: '',
    employeeId: null,
  });

  const isAdmin = user?.role === 'Admin';
  const hasMissionPerm = isAdmin || hasPermission('checkBoxMissionOrders');
  const canCreate = isAdmin || (hasMissionPerm && hasPermission('checkBoxAdd'));
  const canEdit = isAdmin || (hasMissionPerm && hasPermission('checkBoxEdit'));
  const canDelete = isAdmin || (hasMissionPerm && hasPermission('checkBoxDelete'));
  const canPrint = isAdmin || (hasMissionPerm && hasPermission('checkBoxPrint'));

  const handleAdd = () => {
    setEditingOrder(null);
    setIsModalOpen(true);
  };

  const handleEdit = (order) => {
    setEditingOrder(order);
    setIsModalOpen(true);
  };

  const handlePreviewPrint = (order) => {
    setPreviewOrder(order);
  };

  const handleDeleteClick = (order) => {
    setConfirmDeleteState({
      open: true,
      orderId: order.Id,
      label: `أمر بمهمة رقم ${order.OrderNumber}/${order.OrderYear} للموظف ${formatEmployeeName(
        order.Employee,
        ''
      )}`,
      employeeId: order.EmployeeId,
    });
  };

  const confirmDelete = async () => {
    const { orderId, employeeId } = confirmDeleteState;
    setConfirmDeleteState({ open: false, orderId: null, label: '', employeeId: null });
    try {
      await MissionOrderService.delete(orderId);
      refreshMissionOrders(employeeId);
      toast.success('تم حذف أمر المهمة بنجاح');
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'حدث خطأ أثناء حذف أمر المهمة');
    }
  };

  return (
    <div className="flex flex-col h-full font-sans text-slate-800" dir="rtl">
      {/* Unified Filter Bar */}
      <LeavesFilterBar
        provinceFilter={provinceFilter}
        setProvinceFilter={setProvinceFilter}
        directorateFilter={directorateFilter}
        setDirectorateFilter={setDirectorateFilter}
        caseTypeFilter={transportFilter}
        setCaseTypeFilter={setTransportFilter}
        caseTypeOptions={TRANSPORT_FILTER_OPTIONS}
        caseTypeLabel="وسيلة النقل: الكل"
        yearFilter={yearFilter}
        setYearFilter={setYearFilter}
        yearOptions={yearOptions}
        allowedProvinces={allowedProvinces}
        availableMofatishiyat={availableMofatishiyat}
        availableMohafathat={availableMohafathat}
        searchInput={searchInput}
        handleSearchChange={handleSearchChange}
        setPage={setPage}
        canAdd={canCreate}
        onAdd={handleAdd}
        addButtonLabel="أمر بمهمة جديد"
        searchPlaceholder="البحث بالاسم، الرقم، أو الوجهة..."
      />

      {/* Summary Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden flex-1 min-h-0 flex flex-col relative">
        <TableRevalidatingBar active={isRefreshing} />
        <div className="overflow-auto flex-1 min-h-0 custom-scrollbar">
          <table className="w-full text-right border-collapse">
            <thead className="sticky top-0 z-10 bg-white">
              <tr>
                <th className="py-4 px-4 font-medium text-sm text-gray-500 whitespace-nowrap w-[140px] bg-white border-b border-gray-100">
                  الرقم
                </th>
                <th className="py-4 px-4 font-medium text-sm text-gray-500 whitespace-nowrap bg-white border-b border-gray-100">
                  الموظف
                </th>
                <th className="py-4 px-4 font-medium text-sm text-gray-500 whitespace-nowrap bg-white border-b border-gray-100">
                  الرتبة / المنصب
                </th>
                <th className="py-4 px-4 font-medium text-sm text-gray-500 whitespace-nowrap bg-white border-b border-gray-100">
                  الوجهة والموضوع
                </th>
                <th className="py-4 px-4 font-medium text-sm text-gray-500 whitespace-nowrap w-[140px] bg-white border-b border-gray-100">
                  فترة المهمة
                </th>
                <th className="py-4 px-4 font-medium text-sm text-gray-500 whitespace-nowrap w-[135px] bg-white border-b border-gray-100">
                  وسيلة النقل
                </th>
                <th className="py-4 px-4 font-medium text-sm text-gray-500 whitespace-nowrap w-[155px] bg-white border-b border-gray-100">
                  تاريخ التحرير (حرر في)
                </th>
                <th className="py-4 px-4 font-medium text-sm text-gray-500 whitespace-nowrap w-[140px] bg-white border-b border-gray-100 text-center">
                  الإجراءات
                </th>
              </tr>
            </thead>

            <tbody
              aria-busy={showLoading || isRefreshing}
              className="text-sm divide-y divide-gray-100"
            >
              {showLoading ? (
                <TableSkeletonRows
                  rowCount={computeSkeletonRowCount({
                    page,
                    pageSize: limit,
                    total: meta.total,
                  })}
                  columns={[
                    { shape: 'two-line', barWidth: 'w-20', subBarWidth: 'w-28' },
                    { shape: 'two-line', barWidth: 'w-36', subBarWidth: 'w-28' },
                    { shape: 'text', barWidth: 'w-28' },
                    { shape: 'two-line', barWidth: 'w-32', subBarWidth: 'w-20' },
                    { shape: 'two-line', barWidth: 'w-24', subBarWidth: 'w-20' },
                    { shape: 'badge', barWidth: 'w-24' },
                    { shape: 'two-line', barWidth: 'w-24', subBarWidth: 'w-20' },
                    { shape: 'actions', actionCount: 3 },
                  ]}
                />
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-12 text-center text-gray-400">
                    <FileCheck2 size={32} className="mx-auto text-gray-300 mb-2" />
                    لا توجد أوامر بمهمة مسجلة تطابق معايير البحث
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const emp = order.Employee;
                  const empId = order.EmployeeId || emp?.Id;
                  const dirDisplay = emp?.Directorate
                    ? formatProvincialDirectorate(emp.Directorate, emp.Province)
                    : '';

                  return (
                    <tr
                      key={order.Id}
                      className="bg-white hover:bg-emerald-50/25 transition-colors group"
                    >
                      {/* 1. Order Number / Year */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="min-h-[38px] flex flex-col justify-center">
                          <div className="font-mono font-bold text-slate-800" dir="ltr">
                            {order.OrderNumber} / {order.OrderYear}
                          </div>
                          <div
                            className="text-[11px] font-mono text-gray-400 mt-0.5"
                            dir="ltr"
                            title="رمز التحقق الرقمي QR"
                          >
                            {order.VerificationCode}
                          </div>
                        </div>
                      </td>

                      {/* 2. Employee */}
                      <td className="py-3 px-4">
                        <div className="min-h-[38px] flex flex-col justify-center">
                          <Link
                            to={`/employees/${empId}`}
                            state={{ from: location.pathname + location.search }}
                            className="font-bold text-slate-800 hover:text-emerald-700 transition-colors"
                          >
                            {formatEmployeeName(emp, 'غير محدد')}
                          </Link>
                          {(emp?.Province || dirDisplay) && (
                            <div className="text-xs text-gray-400 mt-0.5 truncate max-w-[230px]">
                              {emp?.Province ? `ولاية ${emp.Province}` : ''}
                              {emp?.Province && dirDisplay ? ' — ' : ''}
                              {dirDisplay}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* 3. Rank / Position */}
                      <td
                        className="py-3 px-4 text-gray-700 font-medium max-w-[180px] truncate"
                        title={order.EmployeeRankSnapshot || emp?.JobTitle?.RankName || ''}
                      >
                        {order.EmployeeRankSnapshot || emp?.JobTitle?.RankName || '—'}
                      </td>

                      {/* 4. Destination + Subject */}
                      <td className="py-3 px-4 max-w-[220px]">
                        <div className="min-h-[38px] flex flex-col justify-center">
                          <div
                            className="font-semibold text-slate-800 truncate"
                            title={order.Destination}
                          >
                            {order.Destination}
                          </div>
                          <div
                            className="text-xs text-gray-400 truncate mt-0.5"
                            title={order.MissionSubject}
                          >
                            {order.MissionSubject || 'مهمة إدارية'}
                          </div>
                        </div>
                      </td>

                      {/* 5. Mission Period */}
                      <td className="py-3 px-4 font-mono text-gray-600 whitespace-nowrap">
                        <div className="min-h-[38px] flex flex-col justify-center">
                          <div>
                            <DateText value={order.DepartureDate} />
                          </div>
                          <div className="text-xs text-gray-400 font-sans">
                            إلى <DateText value={order.ReturnDate} />
                          </div>
                        </div>
                      </td>

                      {/* 6. Transport Mode */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
                          <Car size={13} className="text-slate-500" />
                          {order.TransportMode}
                        </span>
                      </td>

                      {/* 7. Issue Date + 3-Day Lock Indicator */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="min-h-[38px] flex flex-col justify-center">
                          <div className="inline-flex items-center gap-1.5 font-mono text-gray-700">
                            <DateText value={order.IssueDate} />
                            {order.isIssueDateLocked && (
                              <span
                                className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-amber-50 text-amber-700 border border-amber-200"
                                title="تاريخ إنشاء الوثيقة مقفل (مرّ أكثر من 3 أيام على الإنشاء)"
                              >
                                <Lock size={11} />
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-gray-400 mt-0.5">
                            الموقّع: {order.SignatoryTitle || 'المدير'}
                          </div>
                        </div>
                      </td>

                      {/* 8. Standardized Row Actions */}
                      <td className="py-3 px-4 text-center whitespace-nowrap w-[140px]">
                        <RowActions
                          actions={[
                            {
                              key: 'preview-print',
                              label: canPrint
                                ? 'معاينة وطباعة الوثيقة (A4)'
                                : 'معاينة الوثيقة (A4)',
                              icon: canPrint ? Printer : Eye,
                              variant: canPrint ? 'print' : 'default',
                              onClick: () => handlePreviewPrint(order),
                            },
                            {
                              key: 'edit',
                              label: 'تعديل الأمر بالمهمة',
                              icon: Pencil,
                              hidden: !canEdit,
                              onClick: () => handleEdit(order),
                            },
                            {
                              key: 'delete',
                              label: 'حذف الأمر بالمهمة',
                              icon: Trash2,
                              variant: 'danger',
                              hidden: !canDelete,
                              onClick: () => handleDeleteClick(order),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Stationary Pagination Footer */}
        <div
          className={`bg-white px-6 py-4 border-t border-gray-100 flex items-center justify-between transition-opacity ${
            showLoading ? 'opacity-60 pointer-events-none' : ''
          }`}
        >
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={showLoading || page === 1}
              className="flex items-center gap-1 px-4 py-1.5 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <ChevronRight size={15} />
              السابق
            </button>
            <button
              type="button"
              className="px-4 py-1.5 bg-emerald-500 text-white rounded-lg text-sm font-medium shadow-sm"
            >
              {meta.page || 1}
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
              disabled={showLoading || page === meta.totalPages || meta.totalPages === 0}
              className="flex items-center gap-1 px-4 py-1.5 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50 transition-colors cursor-pointer"
            >
              التالي
              <ChevronLeft size={15} />
            </button>
          </div>

          <div className="text-sm font-medium text-gray-500">
            إظهار {orders.length} من أصل {meta.total} أمر بمهمة
          </div>

          <div className="flex items-center gap-2 text-sm font-medium text-gray-600">
            أظهر
            <select
              value={limit}
              disabled={showLoading}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
              className="border border-gray-200 rounded-lg px-2 py-1 outline-none bg-white text-slate-800 cursor-pointer disabled:opacity-60"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            مدخلات
          </div>
        </div>
      </div>

      {/* Lazy-Loaded Modals */}
      {(isModalOpen || previewOrder) && (
        <Suspense fallback={null}>
          {isModalOpen && (
            <MissionOrderModal
              isOpen={isModalOpen}
              onClose={() => {
                setIsModalOpen(false);
                setEditingOrder(null);
              }}
              record={editingOrder}
            />
          )}

          {previewOrder && (
            <MissionOrderPrintModal
              isOpen={Boolean(previewOrder)}
              onClose={() => setPreviewOrder(null)}
              order={previewOrder}
            />
          )}
        </Suspense>
      )}

      <ConfirmModal
        open={confirmDeleteState.open}
        title="حذف أمر بمهمة"
        message={`هل أنت متأكد من حذف "${confirmDeleteState.label}"؟`}
        confirmText="حذف"
        onConfirm={confirmDelete}
        onCancel={() =>
          setConfirmDeleteState({ open: false, orderId: null, label: '', employeeId: null })
        }
      />
    </div>
  );
}
