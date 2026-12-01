import React, { useState, useCallback, useEffect, useRef, useMemo, lazy, Suspense } from 'react';
import useSWR from 'swr';
import { useSearchParams, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getAllowedProvinces, getMofatishiyat, getMohafathat } from '../../utils/constants';
import EmployeeStatesService from '../../services/employeeStatesService';
import LeavesFilterBar from './components/LeavesFilterBar';
import ConfirmModal from '../../components/ui/ConfirmModal';
import { useToast } from '../../components/ui/Toast';
import { refreshLeaves } from '../../utils/cacheManager';
import {
  MoreVertical,
  CalendarOff,
  ArrowUpDown,
  Loader2,
  Trash2,
  Printer,
  ChevronRight,
  ChevronLeft,
  UserCheck,
  Edit2,
} from 'lucide-react';
import { DateText } from '../../utils/formatDate';
import { formatEmployeeName } from '../../utils/employeeUtils';
import { LeaveStatusBadge } from '../../components/common/UnifiedBadge';

const EmployeeStateModal = lazy(() => import('./EmployeeStateModal'));
const UnifiedEntryModal = lazy(() => import('./UnifiedEntryModal'));

const RECORD_VIEW_OPTIONS = [
  { id: 'active', label: 'العطل الجارية حالياً' },
  { id: 'resumed', label: 'أرشيف العطل المستأنفة' },
  { id: 'all', label: 'جميع السجلات' },
];
const DEFAULT_RECORD_VIEW = 'active';

const LEAVE_TYPE_OPTIONS = [
  'عطلة سنوية',
  'عطلة مرضية',
  'عطلة أمومة',
  'عطلة استثنائية',
  'عطلة بدون أجر',
  'غياب',
];

const EmployeeStatesList = () => {
  const { user, hasPermission } = useAuth();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const toast = useToast();

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);

  const [statusFilter, setStatusFilter] = useState(DEFAULT_RECORD_VIEW);
  const [stateTypeFilter, setStateTypeFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [provinceFilter, setProvinceFilter] = useState('');
  const [directorateFilter, setDirectorateFilter] = useState('');
  const [searchInput, setSearchInput] = useState(() => searchParams.get('search')?.trim() || '');

  // Sorting state
  const [sortBy, setSortBy] = useState('Id');
  const [sortOrder, setSortOrder] = useState('desc');

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder(field === 'Id' ? 'desc' : 'asc');
    }
    setPage(1);
  };

  const allowedProvinces = useMemo(() => getAllowedProvinces(user), [user]);
  const availableMofatishiyat = useMemo(() => (provinceFilter ? getMofatishiyat(provinceFilter) : []), [provinceFilter]);
  const availableMohafathat = useMemo(() => (provinceFilter ? getMohafathat(provinceFilter) : []), [provinceFilter]);

  const initialSearch = searchParams.get('search')?.trim() || '';
  const [search, setSearch] = useState(initialSearch.length >= 2 ? initialSearch : '');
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
      setSearch(trimmed.length >= 2 || /^\d+$/.test(trimmed) ? trimmed : '');
      setPage(1);
    }, 200);
  }, []);

  const currentYear = new Date().getFullYear();
  const isPastYear = Boolean(yearFilter) && Number(yearFilter) < currentYear;

  // When searching or selecting a past year from the default operational view,
  // automatically search across ALL records so historical leaves appear immediately.
  const isSearchAcrossAll = Boolean(search) && statusFilter === DEFAULT_RECORD_VIEW;
  const isPastYearAcrossAll = isPastYear && statusFilter === DEFAULT_RECORD_VIEW;
  const isAutoExpanded = isSearchAcrossAll || isPastYearAcrossAll;
  const effectiveStatusFilter = isAutoExpanded ? 'all' : statusFilter;

  const abortControllerRef = useRef(null);
  useEffect(() => () => { abortControllerRef.current?.abort(); }, []);

  const fetchStates = useCallback(async (
    [_url, p, l, cat, q, dir, prov, sBy, sOrd, stFilter, stType, yr]
  ) => {
    if (abortControllerRef.current) abortControllerRef.current.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    try {
      const result = await EmployeeStatesService.getAll(
        p, l, cat, q, dir, prov, sBy, sOrd, stFilter, stType, yr,
        { signal: controller.signal }
      );
      if (!result.success) throw new Error("Failed to fetch");
      return result;
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
    }
  }, []);

  const { data, isLoading, mutate } = useSWR(
    ['/api/employee-states', page, limit, '', search, directorateFilter, provinceFilter, sortBy, sortOrder, effectiveStatusFilter, stateTypeFilter, yearFilter],
    fetchStates,
    { revalidateOnFocus: false, keepPreviousData: true }
  );

  const states = Array.isArray(data) ? data : (data?.records || data?.data || []);
  const meta = data?.meta || { total: 0, totalPages: 0, page: 1, counts: {}, years: [] };
  const showLoading = isLoading && !data;

  // "عرض السجلات" dropdown options with live counts
  const viewOptions = useMemo(() => RECORD_VIEW_OPTIONS.map((opt) => {
    const count = meta.counts?.[opt.id];
    return {
      value: opt.id,
      label: count !== undefined ? `${opt.label} (${count})` : opt.label,
    };
  }), [meta.counts]);

  // "السنة" dropdown / stepper: distinct years from DB + current year (+ selected year), desc
  const yearOptions = useMemo(() => Array.from(
    new Set([
      new Date().getFullYear(),
      ...(Array.isArray(meta.years) ? meta.years : []),
      ...(yearFilter ? [Number(yearFilter)] : []),
    ])
  )
    .filter((y) => Number.isInteger(y) && y > 0)
    .sort((a, b) => b - a), [meta.years, yearFilter]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isUnifiedModalOpen, setIsUnifiedModalOpen] = useState(false);
  const [selectedState, setSelectedState] = useState(null);
  const [menuOpenId, setMenuOpenId] = useState(null);

  // Delete confirm state
  const [confirmState, setConfirmState] = useState({ open: false, stateId: null, stateName: '', employeeId: null });

  const handleDelete = (st) => {
    setMenuOpenId(null);
    setConfirmState({ 
      open: true, 
      stateId: st.Id, 
      stateName: st.StateTypeOrReason || '', 
      employeeId: st.EmployeesId || st.EmployeeId 
    });
  };

  const confirmDelete = async () => {
    const { stateId, employeeId } = confirmState;
    setConfirmState({ open: false, stateId: null, stateName: '', employeeId: null });
    try {
      await EmployeeStatesService.delete(stateId);
      refreshLeaves(employeeId);
      toast.success('تم حذف السجل بنجاح');
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'حدث خطأ أثناء الحذف');
    }
  };

  const handleAdd = () => {
    setIsUnifiedModalOpen(true);
  };

  const handleUnifiedSuccess = () => {
    toast.success('تم تسجيل العطلة بنجاح');
  };

  const handleModalSuccess = () => {
    setIsModalOpen(false);
    setSelectedState(null);
  };

  // ── Isolated Dynamic On-Demand Print Handler ──
  const handlePrint = useCallback(async (st) => {
    setMenuOpenId(null);
    try {
      const { printLeaveCertificate } = await import('../../utils/printLeaveCertificate');
      await printLeaveCertificate(st);
    } catch (err) {
      console.error("Print certificate error:", err);
      toast.error("حدث خطأ أثناء إعداد مستند الطباعة");
    }
  }, [toast]);

  const getRowStatus = (endDateStr, isResumed, customEndText) => {
    if (isResumed) return 'resumed';
    if (customEndText) return 'active';
    if (!endDateStr) return 'permanent';

    const endDate = new Date(endDateStr);
    if (isNaN(endDate.getTime())) return 'permanent';

    const today = new Date();
    endDate.setHours(0, 0, 0, 0);
    today.setHours(0, 0, 0, 0);

    const diffTime = endDate - today;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return 'overdue';
    if (diffDays >= 0 && diffDays <= 3) return 'warning';
    return 'active';
  };

  const getStatusStyles = (status) => {
    switch (status) {
      case 'resumed':
        return 'bg-slate-100 text-slate-600 border border-slate-200';
      case 'overdue':
        return 'animate-pulse bg-red-50 text-red-700 border border-red-200';
      case 'warning':
        return 'animate-pulse bg-amber-50 text-amber-700 border border-amber-200';
      case 'permanent':
      case 'active':
      default:
        return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
    }
  };

  const getRowBgStyles = (status) => {
    switch (status) {
      case 'overdue': return 'bg-red-50/40 hover:bg-red-50/70';
      case 'warning': return 'bg-amber-50/40 hover:bg-amber-50/70';
      case 'resumed':
      case 'permanent':
      case 'active':
      default: return 'bg-white hover:bg-gray-50';
    }
  };

  const getStatusLabel = (status) => {
    switch (status) {
      case 'resumed': return 'تم الاستئناف';
      case 'overdue': return 'لم يستأنف (متأخر)';
      case 'warning': return 'يستأنف قريباً';
      case 'permanent': return 'حالة دائمة';
      case 'active': return 'ساري المفعول';
      default: return '-';
    }
  };

  const HeaderCell = ({ 
    label, 
    sortKey = null, 
    currentSort = '', 
    onSort = null, 
    align = 'right', 
    className = '' 
  }) => {
    const isSorted = sortKey && currentSort === sortKey;
    return (
      <th 
        onClick={() => sortKey && onSort?.(sortKey)}
        className={`py-4 px-4 font-medium text-sm text-gray-500 whitespace-nowrap bg-white border-b border-gray-100 select-none ${
          sortKey ? 'cursor-pointer hover:bg-slate-50/80 hover:text-slate-800 group transition-colors' : ''
        } ${align === 'center' ? 'text-center' : ''} ${className}`}
      >
        <div className={`flex items-center gap-1.5 transition-colors ${align === 'center' ? 'justify-center' : ''}`}>
          <span className={isSorted ? 'text-slate-900 font-semibold' : ''}>{label}</span>
          {sortKey && (
            <ArrowUpDown 
              size={12} 
              className={`transition-colors ${
                isSorted 
                  ? 'text-[#10B981] font-bold' 
                  : 'text-gray-300 group-hover:text-gray-500'
              }`} 
            />
          )}
        </div>
      </th>
    );
  };

  return (
    <div className="flex flex-col h-full font-sans text-slate-800" dir="rtl">
      {/* Extracted Filter Controls Bar */}
      <LeavesFilterBar
        viewFilter={statusFilter}
        setViewFilter={setStatusFilter}
        viewOptions={viewOptions}
        provinceFilter={provinceFilter}
        setProvinceFilter={setProvinceFilter}
        directorateFilter={directorateFilter}
        setDirectorateFilter={setDirectorateFilter}
        caseTypeFilter={stateTypeFilter}
        setCaseTypeFilter={setStateTypeFilter}
        caseTypeOptions={LEAVE_TYPE_OPTIONS}
        caseTypeLabel="نوع العطلة: الكل"
        yearFilter={yearFilter}
        setYearFilter={setYearFilter}
        yearOptions={yearOptions}
        allowedProvinces={allowedProvinces}
        availableMofatishiyat={availableMofatishiyat}
        availableMohafathat={availableMohafathat}
        searchInput={searchInput}
        handleSearchChange={handleSearchChange}
        setPage={setPage}
        canAdd={hasPermission('checkBoxAdd') || hasPermission('checkBoxEdit')}
        onAdd={handleAdd}
        addButtonLabel="تسجيل عطلة"
        searchPlaceholder="البحث باسم الموظف أو نوع العطلة..."
      />

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden flex-1 flex flex-col">
        <div className="overflow-x-auto flex-1 custom-scrollbar">
          <table className="w-full text-right border-collapse">
            <thead className="sticky top-0 z-10 bg-white">
              <tr>
                <HeaderCell label="الموظف" sortKey="Employee" currentSort={sortBy} onSort={handleSort} />
                <HeaderCell label="الفئة" sortKey="RecordCategory" currentSort={sortBy} onSort={handleSort} />
                <HeaderCell label="النوع" sortKey="StateTypeOrReason" currentSort={sortBy} onSort={handleSort} />
                <HeaderCell label="تاريخ البداية" sortKey="StartDate" currentSort={sortBy} onSort={handleSort} />
                <HeaderCell label="تاريخ النهاية" sortKey="EndDate" currentSort={sortBy} onSort={handleSort} />
                <HeaderCell label="المدة (أيام)" sortKey="DaysCount" currentSort={sortBy} onSort={handleSort} />
                <HeaderCell label="حالة الاستئناف" sortKey="IsResumed" currentSort={sortBy} onSort={handleSort} />
                <th className="py-4 px-4 font-medium text-sm text-gray-500 whitespace-nowrap bg-white border-b border-gray-100 text-center select-none">الإجراء</th>
              </tr>
            </thead>
            <tbody className="text-sm divide-y divide-gray-100">
              {showLoading ? (
                <tr>
                  <td colSpan="8" className="py-12 text-center text-gray-400">
                    <Loader2 size={32} className="animate-spin mx-auto mb-2 text-emerald-500" />
                    جاري تحميل البيانات...
                  </td>
                </tr>
              ) : states.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-12 text-center text-gray-400">
                    <CalendarOff size={32} className="mx-auto text-gray-300 mb-2" />
                    لا توجد سجلات عطل لعرضها
                  </td>
                </tr>
              ) : (
                states.map((st) => {
                  const status = getRowStatus(st.EndDate, st.IsResumed, st.CustomEndText || st.customEndText);
                  const empId = st?.EmployeesId || st?.EmployeeId || st?.Employee?.Id;
                  return (
                    <tr key={st.Id} className={`${getRowBgStyles(status)} transition-colors group`}>
                      <td className="py-3 px-4 font-bold text-slate-800">
                        {empId ? (
                          <Link
                            to={`/employees/${empId}`}
                            state={{ from: location.pathname + location.search }}
                            className="hover:text-emerald-600 transition-colors"
                          >
                            {formatEmployeeName(st?.Employee, 'غير محدد')}
                          </Link>
                        ) : (
                          formatEmployeeName(st?.Employee, 'غير محدد')
                        )}
                      </td>
                      <td className="py-3 px-4 text-gray-500 font-medium">
                        {st?.RecordCategory || '-'}
                      </td>
                      <td
                        className="py-3 px-4 text-gray-500 font-medium max-w-[180px] truncate"
                        title={
                          (st?.Type || st?.StateTypeOrReason) === 'عطلة استثنائية' && st?.ExceptionalReason
                            ? `عطلة استثنائية (${st.ExceptionalReason})`
                            : (st?.Type || st?.StateTypeOrReason)
                        }
                      >
                        {(st?.Type || st?.StateTypeOrReason) === 'عطلة استثنائية' && st?.ExceptionalReason
                          ? `عطلة استثنائية (${st.ExceptionalReason})`
                          : (st?.Type || st?.StateTypeOrReason || '-')}
                      </td>
                      <td className="py-3 px-4 font-mono text-gray-600">
                        <DateText value={st?.StartDate} />
                      </td>
                      <td className="py-3 px-4 font-mono text-gray-600">
                        {st?.CustomEndText && !st?.IsResumed ? (
                          <span
                            className="inline-block max-w-[200px] truncate font-sans text-xs font-medium text-slate-700"
                            title={st.CustomEndText}
                          >
                            {st.CustomEndText}
                          </span>
                        ) : (
                          <DateText value={st?.EndDate} />
                        )}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-emerald-600 bg-emerald-50/30">
                        {st?.CustomEndText && (!st?.DaysCount || Number(st.DaysCount) === 0) ? (
                          <span className="text-xs font-semibold text-amber-700">غير محددة</span>
                        ) : (
                          st?.DurationDays || st?.DaysCount || 0
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <LeaveStatusBadge status={status} />
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="relative inline-block text-right">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuOpenId(menuOpenId === st.Id ? null : st.Id);
                            }}
                            className="p-1.5 text-gray-400 hover:text-emerald-600 border border-transparent hover:border-gray-200 rounded-lg transition-all cursor-pointer"
                          >
                            <MoreVertical size={18} />
                          </button>

                          {menuOpenId === st.Id && (
                            <div className="absolute left-0 mt-2 w-44 rounded-xl shadow-lg bg-white ring-1 ring-black/5 z-50 py-1 font-sans">
                              {(hasPermission('checkBoxAdd') || hasPermission('checkBoxEdit')) && !st.IsResumed && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedState({ ...st, _openResumption: true });
                                    setIsModalOpen(true);
                                    setMenuOpenId(null);
                                  }}
                                  className="w-full text-right px-4 py-2 text-sm font-bold text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 cursor-pointer transition-colors"
                                >
                                  <UserCheck size={15} className="text-emerald-600" />
                                  إدراج استئناف
                                </button>
                              )}
                              {(hasPermission('checkBoxAdd') || hasPermission('checkBoxEdit')) && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); setSelectedState(st); setIsModalOpen(true); setMenuOpenId(null); }}
                                  className="w-full text-right px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2 cursor-pointer transition-colors"
                                >
                                  <Edit2 size={14} className="text-gray-500" />
                                  تعديل السجل
                                </button>
                              )}
                              {hasPermission('checkBoxPrint') && (st.RecordCategory?.includes('عطلة') || st.StateTypeOrReason === 'سنوية' || st.StateTypeOrReason === 'عطلة سنوية' || st.StateTypeOrReason === 'عطلة مرضية' || st.StateTypeOrReason === 'عطلة أمومة') && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); handlePrint(st); }}
                                  className="w-full text-right px-4 py-2 text-sm text-emerald-600 hover:bg-emerald-50 flex items-center gap-2 cursor-pointer transition-colors"
                                >
                                  <Printer size={14} />
                                  {st.StateTypeOrReason === 'عطلة مرضية' || st.StateTypeOrReason === 'عطلة أمومة' ? 'طباعة المقرر' : 'طباعة السند'}
                                </button>
                              )}
                              {hasPermission('checkBoxDelete') && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); handleDelete(st); }}
                                  className="w-full text-right px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer transition-colors"
                                >
                                  <Trash2 size={14} />
                                  حذف
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="bg-white px-6 py-4 border-t border-gray-100 flex items-center justify-between">
          {/* RTL order: السابق (right) → page (middle) → التالي (left) */}
          <div className="flex gap-2">
            <button
              id="leaves-prev-page"
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="flex items-center gap-1 px-4 py-1.5 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <ChevronRight size={15} />
              السابق
            </button>
            <button className="px-4 py-1.5 bg-emerald-500 text-white rounded-lg text-sm font-medium shadow-sm">
              {meta.page}
            </button>
            <button
              id="leaves-next-page"
              onClick={() => setPage(p => Math.min(meta.totalPages, p + 1))}
              disabled={page === meta.totalPages || meta.totalPages === 0}
              className="flex items-center gap-1 px-4 py-1.5 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50 transition-colors cursor-pointer"
            >
              التالي
              <ChevronLeft size={15} />
            </button>
          </div>

          <div className="text-sm font-medium text-gray-500">
            إظهار {states.length} من أصل {meta.total} مدخل
          </div>

          <div className="flex items-center gap-2 text-sm font-medium text-gray-600">
            أظهر
            <select
              value={limit}
              onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }}
              className="border border-gray-200 rounded-lg px-2 py-1 outline-none bg-white text-slate-800 cursor-pointer"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            مدخلات
          </div>
        </div>
      </div>

      {(isModalOpen || isUnifiedModalOpen) && (
        <Suspense fallback={null}>
          {isModalOpen && (
            <EmployeeStateModal
              isOpen={isModalOpen}
              onClose={() => setIsModalOpen(false)}
              record={selectedState}
              onSuccess={handleModalSuccess}
            />
          )}

          {isUnifiedModalOpen && (
            <UnifiedEntryModal
              isOpen={isUnifiedModalOpen}
              onClose={() => setIsUnifiedModalOpen(false)}
              onSuccess={handleUnifiedSuccess}
              defaultCategory="leave"
              hideCategoryTabs={true}
            />
          )}
        </Suspense>
      )}

      <ConfirmModal
        open={confirmState.open}
        title="حذف السجل"
        message={`هل أنت متأكد من حذف السجل "${confirmState.stateName}"؟`}
        confirmText="حذف"
        onConfirm={confirmDelete}
        onCancel={() => setConfirmState({ open: false, stateId: null, stateName: '' })}
      />
    </div>
  );
};

export default EmployeeStatesList;