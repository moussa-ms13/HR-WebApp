import React, { useState, useEffect, useRef } from 'react';
import { Search, Check, X, User, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  getAllowedProvinces,
  getMofatishiyat,
  getMohafathat,
  formatProvincialDirectorate,
} from '../../utils/constants';
import useDebounce from '../../hooks/useDebounce';
import EmployeeService from '../../services/employeeService';
import { formatEmployeeName } from '../../utils/employeeUtils';

/**
 * CascadingEmployeeSelector
 * Enforces strict mandatory cascade: Province (الولاية) -> Entity (الجهة) -> Employee (الموظف)
 * across registration modals (SpecialCaseModal, EmployeeStateModal, UnifiedEntryModal),
 * and replaces the search input with a clean Selected Employee Box upon selection so
 * "لا توجد نتائج مطابقة" never lingers or blocks form fields below.
 */
export default function CascadingEmployeeSelector({
  isOpen,
  selectedEmployee,
  onSelectEmployee,
  locked = false,
  lockedEmployee = null,
  label = 'الموظف المعني',
  required = true,
}) {
  const { user } = useAuth();
  const allowedProvinces = getAllowedProvinces(user);

  const [selectedProvince, setSelectedProvince] = useState('');
  const [selectedDirectorate, setSelectedDirectorate] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [employees, setEmployees] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const containerRef = useRef(null);
  const searchInputRef = useRef(null);

  const debouncedSearch = useDebounce(searchTerm, 250);
  const canSearch = Boolean(selectedProvince && selectedDirectorate);

  // Reset internal cascade state when modal opens in unlocked mode
  useEffect(() => {
    if (!isOpen) {
      setIsDropdownOpen(false);
      return;
    }
    if (!locked) {
      setSelectedProvince('');
      setSelectedDirectorate('');
      setSearchTerm('');
      setEmployees([]);
      setIsSearching(false);
      setHasFetched(false);
      setIsDropdownOpen(false);
    }
  }, [isOpen, locked]);

  // Close dropdown cleanly on click outside
  useEffect(() => {
    if (!isDropdownOpen) return;
    const handleOutsideMouseDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideMouseDown);
    return () => document.removeEventListener('mousedown', handleOutsideMouseDown);
  }, [isDropdownOpen]);

  // Fetch employees ONLY when unlocked, no employee is selected yet, AND both Province + Entity are chosen
  useEffect(() => {
    if (!isOpen || locked || selectedEmployee || !selectedProvince || !selectedDirectorate) {
      setIsSearching(false);
      if (!selectedProvince || !selectedDirectorate) {
        setEmployees([]);
        setHasFetched(false);
      }
      return;
    }

    const controller = new AbortController();
    let active = true;
    setIsSearching(true);

    EmployeeService.getAll(
      1,
      100,
      debouncedSearch.trim(),
      selectedProvince,
      selectedDirectorate,
      '',
      '',
      'LastName',
      'asc',
      { signal: controller.signal }
    )
      .then((res) => {
        if (!active) return;
        if (res?.success) {
          setEmployees(Array.isArray(res.data) ? res.data : []);
          setHasFetched(true);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err?.name === 'AbortError' || err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
          return;
        }
        console.error('Failed to load unit employees:', err);
        setEmployees([]);
        setHasFetched(true);
      })
      .finally(() => {
        if (active) setIsSearching(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [isOpen, locked, selectedEmployee, selectedProvince, selectedDirectorate, debouncedSearch]);

  // ── Locked View (Pre-selected from Employee Profile OR Edit Existing Record) ──
  if (locked) {
    const displayEmp = lockedEmployee || selectedEmployee;
    const empId = displayEmp?.Id || displayEmp?.id;
    const empName =
      formatEmployeeName(displayEmp) ||
      displayEmp?.name ||
      displayEmp?.FullName ||
      'جاري تحميل بيانات الموظف...';
    const empDir = displayEmp?.Directorate
      ? formatProvincialDirectorate(displayEmp.Directorate, displayEmp.Province)
      : '';

    return (
      <div className="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <User size={18} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-800 truncate">{empName}</p>
            <p className="text-xs text-slate-500 truncate">
              {displayEmp?.Province ? `ولاية ${displayEmp.Province}` : 'الموظف المعني'}
              {empDir ? ` • ${empDir}` : ''}
              {empId ? ` • المعرّف: #${empId}` : ''}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-emerald-700 shrink-0">
          <Check size={13} />
          تم تحديد الموظف
        </span>
      </div>
    );
  }

  const availableMofatishiyat = selectedProvince ? getMofatishiyat(selectedProvince) : [];
  const availableMohafathat = selectedProvince ? getMohafathat(selectedProvince) : [];

  const handleProvinceChange = (e) => {
    const nextProv = e.target.value;
    setSelectedProvince(nextProv);
    setSelectedDirectorate('');
    setSearchTerm('');
    setEmployees([]);
    setHasFetched(false);
    setIsDropdownOpen(false);
    onSelectEmployee(null);
  };

  const handleDirectorateChange = (e) => {
    const nextDir = e.target.value;
    setSelectedDirectorate(nextDir);
    setSearchTerm('');
    setEmployees([]);
    setHasFetched(false);
    setIsDropdownOpen(false);
    onSelectEmployee(null);
  };

  const handlePickEmployee = (emp) => {
    setIsDropdownOpen(false);
    setSearchTerm('');
    onSelectEmployee(emp);
  };

  const handleClearSelection = () => {
    onSelectEmployee(null);
    setSearchTerm('');
    setIsDropdownOpen(true);
    requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
  };

  const selectedId = selectedEmployee?.Id || selectedEmployee?.id;

  return (
    <div ref={containerRef} className="space-y-2">
      <label className="block text-xs font-semibold text-slate-700">
        {label} {required && <span className="text-red-500">*</span>}
      </label>

      {/* Step 1 & 2: Mandatory Province -> Entity Cascade */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <select
          value={selectedProvince}
          onChange={handleProvinceChange}
          className="w-full h-10 px-3 border border-slate-200 hover:border-slate-300 rounded-lg text-sm bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none transition-colors"
        >
          <option value="">اختر الولاية...</option>
          {allowedProvinces.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          value={selectedDirectorate}
          onChange={handleDirectorateChange}
          disabled={!selectedProvince}
          className="w-full h-10 px-3 border border-slate-200 hover:border-slate-300 rounded-lg text-sm bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none transition-colors disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
        >
          <option value="">
            {selectedProvince ? 'اختر الجهة...' : 'اختر الولاية أولاً...'}
          </option>
          {selectedProvince && (
            <>
              {selectedProvince === 'الشلف' && (
                <option
                  value="المديرية الجهوية للأملاك الوطنية"
                  className="font-bold text-emerald-700"
                >
                  المديرية الجهوية للأملاك الوطنية
                </option>
              )}
              <option value="مديرية أملاك الدولة" className="font-bold">
                مديرية أملاك الدولة ({selectedProvince})
              </option>
              {availableMofatishiyat.map((item) => (
                <option key={item} value={item}>
                  -- {item}
                </option>
              ))}
              <option value="مديرية مسح الأراضي والحفظ العقاري" className="font-bold">
                {selectedProvince === 'الشلف'
                  ? 'مديرية مسح الأراضي والحفظ العقاري لولاية الشلف'
                  : `مديرية مسح الأراضي والحفظ العقاري (${selectedProvince})`}
              </option>
              {availableMohafathat.map((item) => (
                <option key={item} value={item}>
                  -- {item}
                </option>
              ))}
            </>
          )}
        </select>
      </div>

      {/* Step 3: Either Locked-In Selected Employee Box OR Scoped Unit Search Input */}
      {selectedEmployee ? (
        <div className="w-full min-h-10 px-3.5 py-2 bg-emerald-50/60 border border-emerald-300 rounded-lg flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
            <div className="w-7 h-7 rounded-md bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <User size={15} />
            </div>
            <span className="text-sm font-bold text-slate-800 truncate">
              {formatEmployeeName(selectedEmployee)}{' '}
              {selectedId && (
                <span className="text-xs font-semibold text-slate-500">
                  ({selectedId})
                </span>
              )}
            </span>

            {selectedEmployee.EmployeeStatus === 'منقول' && (
              <span className="inline-flex items-center px-1.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded text-[11px] font-bold">
                منقول
              </span>
            )}
            {selectedEmployee.EmployeeStatus === 'منتدب' && (
              <span className="inline-flex items-center px-1.5 py-0.5 bg-blue-50 text-blue-800 border border-blue-200 rounded text-[11px] font-bold">
                منتدب
              </span>
            )}

            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-white text-emerald-700 border border-emerald-200 rounded-md text-xs font-semibold shrink-0">
              <Check size={12} />
              تم التحديد
            </span>
          </div>

          <button
            type="button"
            onClick={handleClearSelection}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:text-red-600 bg-white hover:bg-red-50 border border-slate-200 hover:border-red-200 rounded-md transition-colors cursor-pointer shrink-0"
            title="تغيير الموظف"
          >
            <X size={13} />
            <span>تغيير</span>
          </button>
        </div>
      ) : (
        <div className="relative">
          <div className="relative">
            {isSearching ? (
              <Loader2
                className="absolute right-3 top-2.5 text-emerald-600 animate-spin"
                size={18}
              />
            ) : (
              <Search
                className={`absolute right-3 top-2.5 ${
                  canSearch ? 'text-slate-400' : 'text-slate-300'
                }`}
                size={18}
              />
            )}
            <input
              ref={searchInputRef}
              type="text"
              disabled={!canSearch}
              placeholder={
                canSearch
                  ? 'ابحث بالاسم، اللقب، أو المعرّف لاختيار الموظف...'
                  : 'اختر الولاية والجهة أولاً لتحديد الموظف...'
              }
              value={canSearch ? searchTerm : ''}
              onFocus={() => {
                if (canSearch) setIsDropdownOpen(true);
              }}
              onChange={(e) => {
                if (!canSearch) return;
                setSearchTerm(e.target.value);
                setIsDropdownOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setIsDropdownOpen(false);
                }
              }}
              className="w-full h-10 pr-10 pl-4 border border-slate-200 hover:border-slate-300 rounded-lg outline-none bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 text-sm transition-colors disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
            />
          </div>

          {!selectedEmployee && isDropdownOpen && canSearch && (
            <div className="absolute z-30 w-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl max-h-56 overflow-y-auto custom-scrollbar">
              {isSearching && employees.length === 0 ? (
                <div className="p-3.5 text-xs text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 size={14} className="animate-spin text-emerald-600" />
                  <span>جاري تحميل موظفي الجهة...</span>
                </div>
              ) : hasFetched && !isSearching && employees.length === 0 ? (
                <div className="p-3.5 text-sm text-slate-400 text-center">
                  لا توجد نتائج مطابقة
                </div>
              ) : (
                employees.map((emp) => (
                  <div
                    key={emp.Id}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handlePickEmployee(emp);
                    }}
                    className="p-3 text-sm cursor-pointer hover:bg-emerald-50/60 border-b border-slate-100 last:border-0 flex justify-between items-center transition-colors text-slate-700"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-slate-800">
                          {formatEmployeeName(emp)}
                        </span>
                        <span className="text-slate-400 text-xs">({emp.Id})</span>
                        {emp.EmployeeStatus === 'منقول' && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            منقول
                          </span>
                        )}
                        {emp.EmployeeStatus === 'منتدب' && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                            منتدب
                          </span>
                        )}
                        {emp.EmployeeStatus &&
                          !['منقول', 'منتدب', 'نشط', 'مثبت'].includes(
                            emp.EmployeeStatus
                          ) && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                              {emp.EmployeeStatus}
                            </span>
                          )}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5 truncate">
                        {emp.JobTitle?.RankName ? `${emp.JobTitle.RankName} • ` : ''}
                        {formatProvincialDirectorate(emp.Directorate, emp.Province) ||
                          emp.Province}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
