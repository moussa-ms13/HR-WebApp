import React, { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from 'react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import useSWR from 'swr';
import { useAuth } from '../../context/AuthContext';
import EmployeeService from '../../services/employeeService';
import { getAllowedProvinces, getMofatishiyat, getMohafathat } from '../../utils/constants';
import { Search, MoreVertical, Loader2, Users, ArrowUpDown, ChevronDown, ChevronRight, ChevronLeft, Download, RotateCcw } from 'lucide-react';
import { useToast } from '../../components/ui/Toast';
import ConfirmModal from '../../components/ui/ConfirmModal';
import { refreshEmployees } from '../../utils/cacheManager';
import { formatEmployeeName } from '../../utils/employeeUtils';
import { StatutoryStatusBadge, ProfileCompletenessBadge } from '../../components/common/UnifiedBadge';

const EmployeeModal = lazy(() => import('./EmployeeModal'));
const WorkCertificateModal = lazy(() => import('../../components/OfficialDocuments/WorkCertificateModal'));
const WorkDeclarationModal = lazy(() => import('../../components/OfficialDocuments/WorkDeclarationModal'));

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



const EmployeeSearchBox = React.memo(({ initialValue, onCommit }) => {
  const [localValue, setLocalValue] = useState(initialValue || '');
  const debounceRef = useRef(null);

  useEffect(() => {
    setLocalValue(initialValue || '');
  }, [initialValue]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const handleChange = (e) => {
    const val = e.target.value;
    setLocalValue(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      onCommit(val);
    }, 300);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (debounceRef.current) clearTimeout(debounceRef.current);
      onCommit(localValue);
    }
  };

  const handleIconClick = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    onCommit(localValue);
  };

  return (
    <div className="relative w-64">
      <input
        type="text"
        placeholder="ابدأ الكتابة للبحث..."
        value={localValue}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        className="w-full pr-10 pl-4 py-2 bg-gray-50 border-none rounded-lg outline-none text-sm text-slate-700 focus:ring-1 focus:ring-gray-200"
      />
      <button
        type="button"
        onClick={handleIconClick}
        aria-label="بحث"
        className="absolute right-3 top-2.5 text-gray-400 hover:text-emerald-600 transition-colors"
      >
        <Search size={16} />
      </button>
    </div>
  );
});

const SCROLL_STORAGE_KEY = 'employees_list_scroll_state';

const EmployeesList = () => {
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const tableScrollRef = useRef(null);

  // --- Generic Confirm Modal State ---
  const [confirmState, setConfirmState] = useState({ open: false, title: '', message: '', onConfirm: null });
  const showConfirm = (title, message, onConfirm) => setConfirmState({ open: true, title, message, onConfirm });
  const closeConfirm = () => setConfirmState({ open: false, title: '', message: '', onConfirm: null });

  const [isExporting, setIsExporting] = useState(false);

  // Single-source-of-truth filter, search, sort & pagination state derived directly from URL searchParams
  const search = (searchParams.get('search') || '').trim();
  const provinceFilter = searchParams.get('province') || '';
  const directorateFilter = searchParams.get('workplace') || searchParams.get('directorate') || '';
  const fileStatusFilter = searchParams.get('status') || searchParams.get('fileStatus') || '';
  const jobTitleFilter = searchParams.get('jobTitle') || searchParams.get('category') || '';

  const rawPage = parseInt(searchParams.get('page') || '1', 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;

  const rawLimit = parseInt(searchParams.get('limit') || '25', 10);
  const limit = [25, 50, 100].includes(rawLimit) ? rawLimit : 25;

  const sortBy = searchParams.get('sortBy') || 'Id';
  const sortOrder = searchParams.get('sortOrder') === 'asc' ? 'asc' : 'desc';

  const hasActiveFilters = Boolean(
    search ||
    provinceFilter ||
    directorateFilter ||
    fileStatusFilter ||
    jobTitleFilter ||
    sortBy !== 'Id' ||
    sortOrder !== 'desc'
  );

  // Atomically updates URL query params (omitting defaults) with { replace: true } — single fetch per action
  const updateQueryParams = useCallback((patch) => {
    setSearchParams((prev) => {
      const currentSearch = (prev.get('search') || '').trim();
      const currentProvince = prev.get('province') || '';
      const currentWorkplace = prev.get('workplace') || prev.get('directorate') || '';
      const currentStatus = prev.get('status') || prev.get('fileStatus') || '';
      const currentJobTitle = prev.get('jobTitle') || prev.get('category') || '';
      const curPageRaw = parseInt(prev.get('page') || '1', 10);
      const currentPage = Number.isFinite(curPageRaw) && curPageRaw > 0 ? curPageRaw : 1;
      const curLimitRaw = parseInt(prev.get('limit') || '25', 10);
      const currentLimit = [25, 50, 100].includes(curLimitRaw) ? curLimitRaw : 25;
      const currentSortBy = prev.get('sortBy') || 'Id';
      const currentSortOrder = prev.get('sortOrder') === 'asc' ? 'asc' : 'desc';

      const next = {
        search: patch.search !== undefined ? patch.search : currentSearch,
        province: patch.province !== undefined ? patch.province : currentProvince,
        workplace: patch.workplace !== undefined ? patch.workplace : currentWorkplace,
        status: patch.status !== undefined ? patch.status : currentStatus,
        jobTitle: patch.jobTitle !== undefined ? patch.jobTitle : currentJobTitle,
        page: patch.page !== undefined ? patch.page : currentPage,
        limit: patch.limit !== undefined ? patch.limit : currentLimit,
        sortBy: patch.sortBy !== undefined ? patch.sortBy : currentSortBy,
        sortOrder: patch.sortOrder !== undefined ? patch.sortOrder : currentSortOrder,
      };

      const params = new URLSearchParams();
      if (next.search) params.set('search', next.search);
      if (next.province) params.set('province', next.province);
      if (next.workplace) params.set('workplace', next.workplace);
      if (next.status) params.set('status', next.status);
      if (next.jobTitle) params.set('jobTitle', next.jobTitle);
      if (next.page > 1) params.set('page', String(next.page));
      if (next.limit !== 25) params.set('limit', String(next.limit));
      if (next.sortBy !== 'Id' || next.sortOrder !== 'desc') {
        params.set('sortBy', next.sortBy);
        params.set('sortOrder', next.sortOrder);
      }
      return params;
    }, { replace: true });
  }, [setSearchParams]);

  const handleResetFilters = useCallback(() => {
    setSearchParams(new URLSearchParams(), { replace: true });
  }, [setSearchParams]);

  const handleSort = useCallback((field) => {
    const nextOrder = sortBy === field
      ? (sortOrder === 'asc' ? 'desc' : 'asc')
      : (field === 'Id' ? 'desc' : 'asc');
    updateQueryParams({ sortBy: field, sortOrder: nextOrder, page: 1 });
  }, [sortBy, sortOrder, updateQueryParams]);

  const allowedProvinces = useMemo(() => getAllowedProvinces(user), [user]);

  const availableMofatishiyat = useMemo(() => (provinceFilter ? getMofatishiyat(provinceFilter) : []), [provinceFilter]);
  const availableMohafathat = useMemo(() => (provinceFilter ? getMohafathat(provinceFilter) : []), [provinceFilter]);

  const abortControllerRef = useRef(null);
  useEffect(() => () => { abortControllerRef.current?.abort(); }, []);

  const fetchEmployees = useCallback(async (
    [_url, p, l, q, prov, dir, fs, cat, sBy, sOrd]
  ) => {
    if (abortControllerRef.current) abortControllerRef.current.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    try {
      const result = await EmployeeService.getAll(
        p, l, q, prov, dir, fs, cat, sBy, sOrd,
        { signal: controller.signal }
      );
      if (!result.success) throw new Error("Failed to fetch");
      return result;
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
    }
  }, []);

  const { data, error, isLoading, isValidating } = useSWR(
    ['/api/employees', page, limit, search, provinceFilter, directorateFilter, fileStatusFilter, jobTitleFilter, sortBy, sortOrder],
    fetchEmployees,
    { revalidateOnFocus: false, keepPreviousData: true }
  );

  // Semantic SWR States — WAN UX
  const isInitialLoading = !data && isLoading;
  const isRefreshing = !!data && isValidating;

  const employees = data?.data || [];
  const meta = data?.meta || { total: 0, totalPages: 0 };

  // Save scroll position right before navigating to /employees/:id
  const saveScrollBeforeProfile = useCallback((empId) => {
    try {
      const mainEl = document.querySelector('main');
      sessionStorage.setItem(
        SCROLL_STORAGE_KEY,
        JSON.stringify({
          scrollY: window.scrollY || 0,
          mainScrollTop: mainEl ? mainEl.scrollTop : 0,
          tableScrollTop: tableScrollRef.current ? tableScrollRef.current.scrollTop : 0,
          lastEmployeeId: empId,
        })
      );
    } catch (_) {}
  }, []);

  // Restore scroll position once when returning from /employees/:id
  useEffect(() => {
    if (isInitialLoading || employees.length === 0) return;
    let raw = null;
    try {
      raw = sessionStorage.getItem(SCROLL_STORAGE_KEY);
    } catch (_) {}
    if (!raw) return;

    try {
      sessionStorage.removeItem(SCROLL_STORAGE_KEY);
      const saved = JSON.parse(raw);
      requestAnimationFrame(() => {
        if (typeof saved?.scrollY === 'number') {
          window.scrollTo(0, saved.scrollY);
        }
        const mainEl = document.querySelector('main');
        if (mainEl && typeof saved?.mainScrollTop === 'number') {
          mainEl.scrollTop = saved.mainScrollTop;
        }
        if (tableScrollRef.current && typeof saved?.tableScrollTop === 'number') {
          tableScrollRef.current.scrollTop = saved.tableScrollTop;
        }
      });
    } catch (_) {}
  }, [isInitialLoading, employees.length]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [officialDocState, setOfficialDocState] = useState({ type: null, employee: null });
  
  // Dropdown State
  const [openDropdownId, setOpenDropdownId] = useState(null);

  const commitSearch = useCallback((value) => {
    updateQueryParams({ search: value.trim(), page: 1 });
  }, [updateQueryParams]);

  const handleExport = async () => {
    try {
      setIsExporting(true);
      const response = await EmployeeService.exportToExcel();
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'Employees.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error('فشل تصدير البيانات إلى Excel');
    } finally {
      setIsExporting(false);
    }
  };

  const handleAdd = () => {
    setSelectedEmployee(null);
    setIsModalOpen(true);
  };

  const handleModalSuccess = () => {
    setIsModalOpen(false);
    setSelectedEmployee(null);
  };

  const handleDelete = (empOrId) => {
    const id = typeof empOrId === 'object' ? empOrId.Id : empOrId;
    const name = typeof empOrId === 'object' ? formatEmployeeName(empOrId) : `رقم ${id}`;
    showConfirm('حذف الموظف', `هل أنت متأكد من حذف الموظف "${name}"؟`, async () => {
      closeConfirm();
      try {
        await EmployeeService.delete(id);
        refreshEmployees();
        toast.success('تم حذف الموظف بنجاح');
      } catch (err) {
        toast.error('فشل الحذف');
      }
    });
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('.action-dropdown-container')) {
        setOpenDropdownId(null);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  if (error && error.name !== 'CanceledError' && error.code !== 'ERR_CANCELED') {
    return (
      <div className="flex h-full items-center justify-center p-6 text-red-600 bg-red-50 rounded-xl m-6 border border-red-200">
        <div className="text-center">
          <p className="font-bold mb-2">حدث خطأ أثناء تحميل البيانات</p>
          <p className="text-sm">{error.message}</p>
        </div>
      </div>
    );
  }




  return (
    <div className="flex flex-col h-full font-sans text-slate-800" dir="rtl">
      
      {/* Secondary Toolbar (Matching Mockup) */}
      <div className="flex flex-col sm:flex-row justify-between items-center mb-6 bg-white p-3 rounded-xl border border-gray-200">
        
        {/* Right side: Dropdowns & Search */}
        <div className="flex flex-wrap items-center gap-3">
          <select 
            value={provinceFilter}
            onChange={(e) => updateQueryParams({ province: e.target.value, workplace: '', page: 1 })}
            className="flex items-center gap-2 text-sm font-medium text-gray-600 px-3 py-2 hover:bg-gray-50 rounded-lg outline-none bg-transparent cursor-pointer appearance-none"
          >
            <option value="">الولاية: الكل</option>
            {allowedProvinces.map(prov => (
              <option key={prov} value={prov}>{prov}</option>
            ))}
          </select>
          <ChevronDown size={14} className="-mr-6 text-gray-500 pointer-events-none" />
          
          <div className="h-4 w-px bg-gray-200 ml-2"></div>

          <select 
            value={directorateFilter}
            onChange={(e) => updateQueryParams({ workplace: e.target.value, page: 1 })}
            className="flex items-center gap-2 text-sm font-medium text-gray-600 px-3 py-2 hover:bg-gray-50 rounded-lg outline-none bg-transparent cursor-pointer appearance-none"
          >
            <option value="">الجهة: الكل</option>
            {(provinceFilter === 'الشلف' || (!provinceFilter && allowedProvinces.includes('الشلف'))) && (
              <option value="المديرية الجهوية للأملاك الوطنية" className="font-bold text-emerald-700 bg-emerald-50">المديرية الجهوية للأملاك الوطنية</option>
            )}
            <option value="مديرية أملاك الدولة" className="font-bold">مديرية أملاك الدولة</option>
            {availableMofatishiyat.map(item => (
              <option key={item} value={item}>-- {item}</option>
            ))}
            <option value="مديرية مسح الأراضي والحفظ العقاري" className="font-bold">مديرية مسح الأراضي والحفظ العقاري</option>
            {availableMohafathat.map(item => (
              <option key={item} value={item}>-- {item}</option>
            ))}
          </select>
          <ChevronDown size={14} className="-mr-6 text-gray-500 pointer-events-none" />
          
          <div className="h-4 w-px bg-gray-200 ml-2"></div>

          <select 
            value={fileStatusFilter}
            onChange={(e) => updateQueryParams({ status: e.target.value, page: 1 })}
            className="flex items-center gap-2 text-sm font-medium text-gray-600 px-3 py-2 hover:bg-gray-50 rounded-lg outline-none bg-transparent cursor-pointer appearance-none"
          >
            <option value="">حالة الملف: الكل</option>
            <option value="complete">مكتمل</option>
            <option value="incomplete">ناقص</option>
            <option value="مرسم">الحالة: مرسم</option>
            <option value="متربص">الحالة: متربص</option>
            <option value="متعاقد">الحالة: متعاقد</option>
          </select>
          <ChevronDown size={14} className="-mr-6 text-gray-500 pointer-events-none" />
          
          <div className="h-4 w-px bg-gray-200 ml-2"></div>

          <EmployeeSearchBox initialValue={search} onCommit={commitSearch} />

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
              title="مسح جميع الفلاتر والعودة للوضع الافتراضي"
            >
              <RotateCcw size={14} />
              مسح الفلاتر
            </button>
          )}
        </div>

        {/* Left side: Add Button & Export Button */}
        <div className="flex items-center gap-3">
          <button
            onClick={handleExport}
            disabled={isExporting}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 hover:text-emerald-600 transition-colors font-medium shadow-sm text-sm disabled:opacity-50"
          >
            {isExporting ? <span className="animate-spin text-emerald-600 px-1">⟳</span> : <Download size={16} />}
            تصدير إلى Excel
          </button>

          {hasPermission('checkBoxAdd') && (
            <button
              onClick={handleAdd}
              className="flex items-center justify-center gap-1.5 px-5 py-2 text-white rounded-lg transition-colors font-medium shadow-sm text-sm"
              style={{ backgroundColor: '#10b981' }} // Emerald-500
            >
              إضافة موظف
            </button>
          )}

          {/* Stats Badge */}
          {meta.total > 0 && (
            <div className="flex items-center gap-2 px-4 py-2 bg-emerald-50 border border-emerald-200 rounded-lg text-sm font-medium text-emerald-800">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-500 text-white text-xs font-bold">{meta.totalCompletedFiles || 0}</span>
              <span>ملف مكتمل من أصل <strong>{meta.total}</strong> موظفاً</span>
            </div>
          )}
        </div>
      </div>



      {/* DataGrid */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden flex-1 flex flex-col relative">
        <div ref={tableScrollRef} className="overflow-auto flex-1 custom-scrollbar">
          <table className="w-full text-right border-collapse">
            <thead className="sticky top-0 z-10 bg-white">
              <tr>
                <HeaderCell label="الرقم الوظيفي" sortKey="Id" currentSort={sortBy} onSort={handleSort} />
                <HeaderCell label="اللقب والاسم" sortKey="LastName" currentSort={sortBy} onSort={handleSort} />
                <HeaderCell label="اللقب والاسم (FR)" sortKey="LastNameFr" currentSort={sortBy} onSort={handleSort} align="center" />
                <HeaderCell label="الولاية" sortKey="Province" currentSort={sortBy} onSort={handleSort} />
                <HeaderCell label="الحالة" sortKey="EmployeeStatus" currentSort={sortBy} onSort={handleSort} />
                <HeaderCell label="الملف" sortKey="IsProfileComplete" currentSort={sortBy} onSort={handleSort} />
                <th className="py-4 px-4 font-medium text-sm text-gray-500 whitespace-nowrap bg-white border-b border-gray-100 text-center select-none">الإجراء</th>
              </tr>
            </thead>
            <tbody className={`text-sm divide-y divide-gray-100 transition-opacity duration-75 ${isRefreshing ? 'opacity-80' : 'opacity-100'}`}>
              {isInitialLoading ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-gray-400">
                    <Loader2 size={32} className="animate-spin mx-auto mb-2 text-emerald-500" />
                    جاري تحميل البيانات...
                  </td>
                </tr>
              ) : employees.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-gray-400">
                    <Users size={32} className="mx-auto text-gray-300 mb-2" />
                    لا يوجد موظفين لعرضهم
                  </td>
                </tr>
              ) : (
                employees.map((emp) => (
                  <tr key={emp.Id} className="hover:bg-slate-50/50 transition-colors group">
                    <td className="py-3 px-4 text-gray-500 font-mono text-xs">{emp.Id}</td>
                    
                    {/* Name */}
                    <td className="py-3 px-4">
                      <Link
                        to={`/employees/${emp.Id}`}
                        state={{ from: location.pathname + location.search }}
                        onClick={() => saveScrollBeforeProfile(emp.Id)}
                        className="font-bold text-slate-800 hover:text-emerald-600 transition-colors"
                      >
                        {formatEmployeeName(emp)}
                      </Link>
                    </td>

                    {/* French Name */}
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      <span dir="ltr" className="inline-block font-semibold text-slate-700 text-center">
                        {emp.LastNameFr ? `${emp.LastNameFr} ${emp.NameFr || ''}`.trim() : '—'}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-slate-700">{emp.Province}</td>
                    
                    {/* Status */}
                    <td className="py-3 px-4">
                      <StatutoryStatusBadge status={emp.EmployeeStatus} />
                    </td>

                    {/* Profile Completion */}
                    <td className="py-3 px-4 text-center">
                      <ProfileCompletenessBadge isComplete={emp.IsProfileComplete} />
                    </td>

                    {/* Action */}
                    <td className="py-3 px-4 text-center">
                      <div className="relative inline-block text-right action-dropdown-container">
                        <button 
                          onClick={(e) => { e.stopPropagation(); setOpenDropdownId(openDropdownId === emp.Id ? null : emp.Id); }}
                          className="p-1.5 text-gray-400 hover:text-emerald-600 border border-transparent hover:border-gray-200 rounded-lg transition-all"
                        >
                          <MoreVertical size={18} />
                        </button>
                        
                        {openDropdownId === emp.Id && (
                          <div className="absolute left-0 mt-2 w-52 rounded-xl shadow-lg bg-white ring-1 ring-black ring-opacity-5 z-50">
                            <div className="py-1" role="menu">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  saveScrollBeforeProfile(emp.Id);
                                  setOpenDropdownId(null);
                                  navigate(`/employees/${emp.Id}`, { state: { from: location.pathname + location.search } });
                                }}
                                className="w-full text-right px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2 cursor-pointer"
                              >
                                عرض الملف الشخصي
                              </button>
                              {hasPermission('checkBoxEdit') && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); setSelectedEmployee(emp); setIsModalOpen(true); setOpenDropdownId(null); }}
                                  className="w-full text-right px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2 cursor-pointer"
                                >
                                  تعديل
                                </button>
                              )}

                              <div className="my-1 border-t border-slate-100" />

                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOfficialDocState({ type: 'work-certificate', employee: emp });
                                  setOpenDropdownId(null);
                                }}
                                className="w-full text-right px-4 py-2 text-sm text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 flex items-center gap-2 cursor-pointer"
                              >
                                شهادة عمل
                              </button>

                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOfficialDocState({ type: 'work-declaration', employee: emp });
                                  setOpenDropdownId(null);
                                }}
                                className="w-full text-right px-4 py-2 text-sm text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 flex items-center gap-2 cursor-pointer"
                              >
                                إقرار بالعمل
                              </button>

                              {hasPermission('checkBoxDelete') && (
                                <>
                                  <div className="my-1 border-t border-slate-100" />
                                  <button
                                    onClick={(e) => { e.stopPropagation(); handleDelete(emp); setOpenDropdownId(null); }}
                                    className="w-full text-right px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                                  >
                                    حذف
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="bg-white px-6 py-4 border-t border-gray-100 flex items-center justify-between">
          {/* RTL order: السابق (right) → page (middle) → التالي (left) */}
          <div className="flex gap-2">
            <button
              id="employees-prev-page"
              onClick={() => updateQueryParams({ page: Math.max(1, page - 1) })}
              disabled={page === 1}
              className="flex items-center gap-1 px-4 py-1.5 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50 transition-colors"
            >
              <ChevronRight size={15} />
              السابق
            </button>
            <button className="px-4 py-1.5 bg-emerald-500 text-white rounded-lg text-sm font-medium shadow-sm">
              {meta.page || page}
            </button>
            <button
              id="employees-next-page"
              onClick={() => updateQueryParams({ page: Math.min(meta.totalPages, page + 1) })}
              disabled={page === meta.totalPages || meta.totalPages === 0}
              className="flex items-center gap-1 px-4 py-1.5 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50 transition-colors"
            >
              التالي
              <ChevronLeft size={15} />
            </button>
          </div>

          <div className="text-sm font-medium text-gray-500">
            إظهار {employees.length} من أصل {meta.total} مدخل
          </div>

          <div className="flex items-center gap-2 text-sm font-medium text-gray-600">
            أظهر
            <select 
              value={limit}
              onChange={(e) => updateQueryParams({ limit: Number(e.target.value), page: 1 })}
              className="border border-gray-200 rounded-lg px-2 py-1 outline-none bg-white text-slate-800"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            مدخلات
          </div>
        </div>
      </div>

      {isModalOpen && (
        <Suspense fallback={null}>
          <EmployeeModal 
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            employee={selectedEmployee}
            onSuccess={handleModalSuccess}
          />
        </Suspense>
      )}

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmText="حذف"
        onConfirm={confirmState.onConfirm}
        onCancel={closeConfirm}
      />

      <Suspense fallback={null}>
        {officialDocState.type === 'work-certificate' && (
          <WorkCertificateModal
            isOpen={true}
            onClose={() => setOfficialDocState({ type: null, employee: null })}
            employee={officialDocState.employee}
          />
        )}
        {officialDocState.type === 'work-declaration' && (
          <WorkDeclarationModal
            isOpen={true}
            onClose={() => setOfficialDocState({ type: null, employee: null })}
            employee={officialDocState.employee}
          />
        )}
      </Suspense>
    </div>
  );
};

export default EmployeesList;
