import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Loader2,
  Printer,
  Save,
  Eye,
  EyeOff,
  Lock,
  ChevronDown,
  FileCheck2,
  CreditCard,
} from 'lucide-react';
import MissionOrderService from '../../services/missionOrderService';
import { refreshMissionOrders } from '../../utils/cacheManager';
import { useToast } from '../../components/ui/Toast';
import CascadingEmployeeSelector from '../../components/common/CascadingEmployeeSelector';
import MissionOrderDocument from '../../components/MissionOrders/MissionOrderDocument';
import { printMissionOrderInIframe } from '../../components/MissionOrders/printMissionOrder';
import {
  resolveEmployeeDirectorate,
  resolveEmployeeJobTitle,
  toIsoDateInput,
  getTodayIsoDate,
} from '../../components/OfficialDocuments/officialDocumentUtils';
import { formatEmployeeName } from '../../utils/employeeUtils';

export const TRANSPORT_PRESETS = [
  'سيارة إدارية',
  'سيارة خاصة',
  'كل الوسائل',
  'النقل العمومي',
  'قطار',
  'طائرة',
];

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
const DEFAULT_ISSUER = 'المدير الجهوي للأملاك الوطنية بالشلف';
const DEFAULT_DEPARTURE = 'المديرية الجهوية للأملاك الوطنية بالشلف';

function resolveEmployeeDisplayPosition(emp) {
  if (!emp) return '';
  const pos = String(emp.AssignedPosition || '').trim();
  const status = String(emp.EmployeeStatus || '').trim();
  if (
    status !== 'متعاقد' &&
    pos &&
    !['-', '—', '/', 'بدون', 'لا يوجد', 'غير محدد'].includes(pos)
  ) {
    return pos;
  }
  return resolveEmployeeJobTitle(emp);
}

export default function MissionOrderModal({
  isOpen,
  onClose,
  onSuccess,
  record = null,
  preSelectedEmployee = null,
}) {
  const toast = useToast();
  const isEdit = Boolean(record?.Id);

  const [loading, setLoading] = useState(false);
  const [savingMode, setSavingMode] = useState(null); // 'save' | 'print' | null
  const [error, setError] = useState('');
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [orderNumberTouched, setOrderNumberTouched] = useState(false);
  const [showIdSection, setShowIdSection] = useState(false);
  const [showPreview, setShowPreview] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1100 : true
  );
  const [transportChoice, setTransportChoice] = useState('سيارة إدارية');
  const [customTransport, setCustomTransport] = useState('');

  const todayStr = getTodayIsoDate();
  const currentYear = new Date().getFullYear();

  const [form, setForm] = useState({
    OrderNumber: '',
    OrderYear: currentYear,
    IssuerTitle: DEFAULT_ISSUER,
    EmployeeRankSnapshot: '',
    EmployeeUnitSnapshot: '',
    DepartureLocation: DEFAULT_DEPARTURE,
    Destination: '',
    MissionSubject: 'مهمة إدارية',
    DepartureDate: todayStr,
    DepartureTime: '',
    ReturnDate: todayStr,
    ReturnTime: '',
    IdDocument: '',
    IdDocumentDate: '',
    IdDocumentPlace: '',
    SignatoryTitle: 'المدير',
    PrefillTravelGrid: false,
    IssueDate: todayStr,
    Notes: '',
  });

  // Strict 3-Day Lock on IssueDate (Server flag + client clock guard)
  const isIssueDateLocked = useMemo(() => {
    if (!isEdit || !record) return false;
    if (record.isIssueDateLocked === true) return true;
    if (record.CreatedAt) {
      const elapsed = Date.now() - new Date(record.CreatedAt).getTime();
      if (elapsed > THREE_DAYS_MS) return true;
    }
    return false;
  }, [isEdit, record]);

  const effectiveTransport =
    transportChoice === 'أخرى' ? customTransport.trim() : transportChoice;

  // Initialize form on open
  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setLoading(false);
    setSavingMode(null);

    if (record) {
      const emp = record.Employee || preSelectedEmployee || null;
      setSelectedEmployee(emp);
      setOrderNumberTouched(true);

      const savedTransport = String(record.TransportMode || 'سيارة إدارية').trim();
      if (TRANSPORT_PRESETS.includes(savedTransport)) {
        setTransportChoice(savedTransport);
        setCustomTransport('');
      } else {
        setTransportChoice('أخرى');
        setCustomTransport(savedTransport);
      }

      const hasIdDoc = Boolean(
        record.IdDocument || record.IdDocumentDate || record.IdDocumentPlace
      );
      setShowIdSection(hasIdDoc);

      setForm({
        OrderNumber: record.OrderNumber || '',
        OrderYear: record.OrderYear || currentYear,
        IssuerTitle: record.IssuerTitle || DEFAULT_ISSUER,
        EmployeeRankSnapshot: record.EmployeeRankSnapshot || '',
        EmployeeUnitSnapshot: record.EmployeeUnitSnapshot || '',
        DepartureLocation: record.DepartureLocation || DEFAULT_DEPARTURE,
        Destination: record.Destination || '',
        MissionSubject: record.MissionSubject || 'مهمة إدارية',
        DepartureDate: toIsoDateInput(record.DepartureDate) || todayStr,
        DepartureTime: record.DepartureTime || '',
        ReturnDate: toIsoDateInput(record.ReturnDate) || todayStr,
        ReturnTime: record.ReturnTime || '',
        IdDocument: record.IdDocument || '',
        IdDocumentDate: toIsoDateInput(record.IdDocumentDate) || '',
        IdDocumentPlace: record.IdDocumentPlace || '',
        SignatoryTitle: record.SignatoryTitle || 'المدير',
        PrefillTravelGrid: Boolean(record.PrefillTravelGrid),
        IssueDate: toIsoDateInput(record.IssueDate) || todayStr,
        Notes: record.Notes || '',
      });
    } else {
      const initEmp = preSelectedEmployee || null;
      setSelectedEmployee(initEmp);
      setOrderNumberTouched(false);
      setShowIdSection(false);
      setTransportChoice('سيارة إدارية');
      setCustomTransport('');

      const unitStr = initEmp ? resolveEmployeeDirectorate(initEmp) : '';
      const rankStr = initEmp ? resolveEmployeeDisplayPosition(initEmp) : '';

      setForm({
        OrderNumber: '',
        OrderYear: currentYear,
        IssuerTitle: DEFAULT_ISSUER,
        EmployeeRankSnapshot: rankStr,
        EmployeeUnitSnapshot: unitStr,
        DepartureLocation: unitStr || DEFAULT_DEPARTURE,
        Destination: '',
        MissionSubject: 'مهمة إدارية',
        DepartureDate: todayStr,
        DepartureTime: '',
        ReturnDate: todayStr,
        ReturnTime: '',
        IdDocument: '',
        IdDocumentDate: '',
        IdDocumentPlace: '',
        SignatoryTitle: 'المدير',
        PrefillTravelGrid: false,
        IssueDate: todayStr,
        Notes: '',
      });
    }
  }, [isOpen, record, preSelectedEmployee, currentYear, todayStr]);

  // Auto-fetch next sequential OrderNumber when creating a new mission order
  useEffect(() => {
    if (!isOpen || isEdit || orderNumberTouched) return;
    let active = true;
    const yr = Number(form.OrderYear) || currentYear;
    MissionOrderService.getNextNumber(yr)
      .then((res) => {
        if (!active) return;
        const nextNum = res?.data?.nextNumber;
        if (nextNum) {
          setForm((prev) => ({ ...prev, OrderNumber: String(nextNum) }));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, isEdit, orderNumberTouched, form.OrderYear, currentYear]);

  if (!isOpen) return null;

  const handleEmployeePick = (emp) => {
    setSelectedEmployee(emp);
    if (emp) {
      const unitStr = resolveEmployeeDirectorate(emp);
      const rankStr = resolveEmployeeDisplayPosition(emp);
      setForm((prev) => ({
        ...prev,
        EmployeeRankSnapshot: rankStr,
        EmployeeUnitSnapshot: unitStr,
        DepartureLocation: unitStr || DEFAULT_DEPARTURE,
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        EmployeeRankSnapshot: '',
        EmployeeUnitSnapshot: '',
      }));
    }
  };

  const updateField = (key, val) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  // Live preview object mirroring exact persisted/printed fields
  const livePreviewOrder = {
    OrderNumber: form.OrderNumber,
    OrderYear: form.OrderYear,
    VerificationCode:
      record?.VerificationCode ||
      `MO-${form.OrderYear || currentYear}-${String(form.OrderNumber || '0').padStart(
        4,
        '0'
      )}-EMP${selectedEmployee?.Id || selectedEmployee?.id || 0}`,
    IssuerTitle: form.IssuerTitle,
    EmployeeFullName: selectedEmployee ? formatEmployeeName(selectedEmployee, '') : '',
    EmployeeRankSnapshot: form.EmployeeRankSnapshot,
    EmployeeUnitSnapshot: form.EmployeeUnitSnapshot,
    DepartureLocation: form.DepartureLocation,
    Destination: form.Destination,
    MissionSubject: form.MissionSubject,
    TransportMode: effectiveTransport || 'سيارة إدارية',
    DepartureDate: form.DepartureDate,
    DepartureTime: form.DepartureTime,
    ReturnDate: form.ReturnDate,
    ReturnTime: form.ReturnTime,
    IdDocument: form.IdDocument,
    IdDocumentDate: form.IdDocumentDate,
    IdDocumentPlace: form.IdDocumentPlace,
    SignatoryTitle: form.SignatoryTitle,
    PrefillTravelGrid: form.PrefillTravelGrid,
    IssueDate: form.IssueDate,
  };

  const handleSubmit = async (shouldPrintAfterSave = false) => {
    setError('');

    const empId =
      record?.EmployeeId || selectedEmployee?.Id || selectedEmployee?.id || null;
    if (!empId) {
      setError('يرجى تحديد الولاية والجهة واختيار الموظف المعني أولاً.');
      return;
    }
    if (!form.Destination.trim()) {
      setError('يرجى إدخال وجهة المهمة (الحقل «إلى»).');
      return;
    }
    if (!form.DepartureDate || !form.ReturnDate) {
      setError('يرجى تحديد تاريخ الذهاب وتاريخ الرجوع.');
      return;
    }
    if (form.ReturnDate < form.DepartureDate) {
      setError('تاريخ الرجوع يجب أن يكون مساوياً أو لاحقاً لتاريخ الذهاب.');
      return;
    }
    if (!form.IssueDate) {
      setError('يرجى تحديد تاريخ إنشاء الوثيقة (حرر في).');
      return;
    }
    if (transportChoice === 'أخرى' && !customTransport.trim()) {
      setError('يرجى كتابة وسيلة النقل المخصصة أو اختيار وسيلة من القائمة.');
      return;
    }

    const payload = {
      EmployeeId: Number(empId),
      OrderNumber: form.OrderNumber.trim(),
      OrderYear: Number(form.OrderYear) || currentYear,
      IssuerTitle: form.IssuerTitle.trim() || DEFAULT_ISSUER,
      EmployeeRankSnapshot: form.EmployeeRankSnapshot.trim() || null,
      EmployeeUnitSnapshot: form.EmployeeUnitSnapshot.trim() || null,
      DepartureLocation: form.DepartureLocation.trim() || DEFAULT_DEPARTURE,
      Destination: form.Destination.trim(),
      MissionSubject: form.MissionSubject.trim() || 'مهمة إدارية',
      TransportMode: effectiveTransport || 'سيارة إدارية',
      DepartureDate: form.DepartureDate,
      DepartureTime: form.DepartureTime.trim() || null,
      ReturnDate: form.ReturnDate,
      ReturnTime: form.ReturnTime.trim() || null,
      IdDocument: form.IdDocument.trim() || null,
      IdDocumentDate: form.IdDocumentDate || null,
      IdDocumentPlace: form.IdDocumentPlace.trim() || null,
      SignatoryTitle: form.SignatoryTitle || 'المدير',
      PrefillTravelGrid: Boolean(form.PrefillTravelGrid),
      Notes: form.Notes.trim() || null,
    };

    // Do NOT send altered IssueDate if locked after 3 days
    if (!isIssueDateLocked) {
      payload.IssueDate = form.IssueDate;
    }

    setLoading(true);
    setSavingMode(shouldPrintAfterSave ? 'print' : 'save');
    try {
      const res = isEdit
        ? await MissionOrderService.update(record.Id, payload)
        : await MissionOrderService.create(payload);

      const savedOrder = res?.data;
      refreshMissionOrders(empId);
      toast.success(isEdit ? 'تم تحديث أمر المهمة بنجاح' : 'تم إصدار وحفظ أمر المهمة بنجاح');

      onSuccess?.(savedOrder);
      onClose();

      if (shouldPrintAfterSave && savedOrder) {
        await printMissionOrderInIframe(savedOrder);
      }
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.message ||
        'تعذر حفظ أمر المهمة. يرجى المحاولة مرة أخرى.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
      setSavingMode(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-2 sm:p-4"
      dir="rtl"
    >
      <div
        className={`bg-white rounded-2xl shadow-2xl w-full ${
          showPreview ? 'max-w-[1380px]' : 'max-w-3xl'
        } h-[93vh] flex flex-col overflow-hidden border border-slate-200 transition-all`}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-white border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <FileCheck2 size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-800 truncate">
                {isEdit
                  ? `تعديل أمر بمهمة رقم ${record.OrderNumber}/${record.OrderYear}`
                  : 'إصدار أمر بمهمة جديد (Ordre de Mission)'}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                وثيقة إدارية رسمية من صفحتين A4 (الأمر بالمهمة + ملحق تنفيذ التنقل والتأشيرات)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                showPreview
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {showPreview ? <EyeOff size={14} /> : <Eye size={14} />}
              <span>{showPreview ? 'إخفاء المعاينة' : 'معاينة الوثيقة قبل الطباعة'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Body: Split Form + Live 2-Page Preview */}
        <div className="flex-1 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden min-h-0">
          {/* Right Pane: Entry Form */}
          <div
            className={`${
              showPreview ? 'w-full lg:w-[48%] xl:w-[45%] border-b lg:border-b-0 lg:border-l border-slate-200' : 'w-full'
            } lg:overflow-y-auto p-5 space-y-4 custom-scrollbar shrink-0 lg:shrink`}
          >
            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {error}
              </div>
            )}

            {/* 1. Cascading Employee Selector */}
            <CascadingEmployeeSelector
              isOpen={isOpen}
              selectedEmployee={selectedEmployee}
              onSelectEmployee={handleEmployeePick}
              locked={Boolean(record || preSelectedEmployee)}
              lockedEmployee={record?.Employee || preSelectedEmployee}
              label="الموظف المأمور بالمهمة"
              required={true}
            />

            {/* 2. Order Number, Year, & Issue Date (with strict 3-day lock) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  رقم الأمر بالمهمة <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.OrderNumber}
                  onChange={(e) => {
                    setOrderNumberTouched(true);
                    updateField('OrderNumber', e.target.value);
                  }}
                  placeholder="تلقائي..."
                  className="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm font-mono focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  السنة <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min={2020}
                  max={2100}
                  value={form.OrderYear}
                  onChange={(e) => updateField('OrderYear', e.target.value)}
                  className="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm font-mono focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  تاريخ التحرير (حرر في) <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={form.IssueDate}
                  disabled={isIssueDateLocked}
                  readOnly={isIssueDateLocked}
                  onChange={(e) => {
                    if (!isIssueDateLocked) updateField('IssueDate', e.target.value);
                  }}
                  className={`w-full h-10 px-3 border rounded-lg text-sm font-mono outline-none transition-colors ${
                    isIssueDateLocked
                      ? 'bg-amber-50/70 border-amber-300 text-amber-900 cursor-not-allowed'
                      : 'bg-white border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20'
                  }`}
                />
              </div>
            </div>

            {isIssueDateLocked && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                <Lock size={14} className="shrink-0 text-amber-600" />
                <span>مقفل — مرّ أكثر من 3 أيام على الإنشاء (لا يمكن تعديل تاريخ تحرير الوثيقة)</span>
              </div>
            )}

            {/* 3. Issuer & Employee Snapshot Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  المنصب / الرتبة بالوثيقة
                </label>
                <input
                  type="text"
                  value={form.EmployeeRankSnapshot}
                  onChange={(e) => updateField('EmployeeRankSnapshot', e.target.value)}
                  placeholder="يُملأ تلقائياً من ملف الموظف..."
                  className="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  التابع(ة) لـ
                </label>
                <input
                  type="text"
                  value={form.EmployeeUnitSnapshot}
                  onChange={(e) => updateField('EmployeeUnitSnapshot', e.target.value)}
                  placeholder="المديرية / المفتشية / المحافظة..."
                  className="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                />
              </div>
            </div>

            {/* 4. Departure, Destination & Subject */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  الذهاب في مهمة من <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.DepartureLocation}
                  onChange={(e) => updateField('DepartureLocation', e.target.value)}
                  className="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  الوجهة (إلى) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.Destination}
                  onChange={(e) => updateField('Destination', e.target.value)}
                  placeholder="مثال: الجزائر العاصمة / ولاية غليزان..."
                  className="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  الموضوع الكامل للمهمة <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.MissionSubject}
                  onChange={(e) => updateField('MissionSubject', e.target.value)}
                  placeholder="مهمة إدارية"
                  className="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  وسيلة النقل <span className="text-red-500">*</span>
                </label>
                <select
                  value={transportChoice}
                  onChange={(e) => setTransportChoice(e.target.value)}
                  className="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                >
                  {TRANSPORT_PRESETS.map((mode) => (
                    <option key={mode} value={mode}>
                      {mode}
                    </option>
                  ))}
                  <option value="أخرى">أخرى (تحديد يدوي)...</option>
                </select>
                {transportChoice === 'أخرى' && (
                  <input
                    type="text"
                    value={customTransport}
                    onChange={(e) => setCustomTransport(e.target.value)}
                    placeholder="اكتب وسيلة النقل..."
                    className="mt-2 w-full h-9 px-3 border border-slate-200 rounded-lg text-sm focus:border-emerald-500 outline-none"
                  />
                )}
              </div>
            </div>

            {/* 5. Dates & Optional Times */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-2 p-3 rounded-xl bg-slate-50/80 border border-slate-200/80">
                <label className="block text-xs font-semibold text-slate-700">
                  تاريخ وتوقيت الذهاب <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={form.DepartureDate}
                  onChange={(e) => {
                    const nextDep = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      DepartureDate: nextDep,
                      ReturnDate:
                        prev.ReturnDate && prev.ReturnDate < nextDep ? nextDep : prev.ReturnDate,
                    }));
                  }}
                  className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-sm font-mono focus:border-emerald-500 outline-none"
                />
                <input
                  type="text"
                  value={form.DepartureTime}
                  onChange={(e) => updateField('DepartureTime', e.target.value)}
                  placeholder="التوقيت (اختياري — مثال: 08:00 سا صباحا)"
                  className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs focus:border-emerald-500 outline-none"
                />
              </div>

              <div className="space-y-2 p-3 rounded-xl bg-slate-50/80 border border-slate-200/80">
                <label className="block text-xs font-semibold text-slate-700">
                  تاريخ وتوقيت الرجوع <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  min={form.DepartureDate || undefined}
                  value={form.ReturnDate}
                  onChange={(e) => updateField('ReturnDate', e.target.value)}
                  className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-sm font-mono focus:border-emerald-500 outline-none"
                />
                <input
                  type="text"
                  value={form.ReturnTime}
                  onChange={(e) => updateField('ReturnTime', e.target.value)}
                  placeholder="التوقيت (اختياري — مثال: 17:00 سا مساءا)"
                  className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs focus:border-emerald-500 outline-none"
                />
              </div>
            </div>

            {/* 6. Signatory, Issuer & Page 2 Travel Grid Prefill */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  صفة الآمر بالمهمة (أعلى الوثيقة)
                </label>
                <input
                  type="text"
                  value={form.IssuerTitle}
                  onChange={(e) => updateField('IssuerTitle', e.target.value)}
                  className="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm focus:border-emerald-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  الموقّع أسفل الوثيقة
                </label>
                <div className="grid grid-cols-2 gap-2 h-10">
                  {['المدير', 'المدير الفرعي'].map((sig) => (
                    <button
                      key={sig}
                      type="button"
                      onClick={() => updateField('SignatoryTitle', sig)}
                      className={`rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                        form.SignatoryTitle === sig
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {sig}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-50/50 border border-emerald-200/80 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.PrefillTravelGrid}
                onChange={(e) => updateField('PrefillTravelGrid', e.target.checked)}
                className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
              />
              <span className="text-xs font-semibold text-slate-700">
                تعبئة السطر الأول من جدول «تنفيذ التنقل» تلقائياً في الصفحة الثانية (الملحق)
              </span>
            </label>

            {/* 7. Collapsible Identity Document Section */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowIdSection((v) => !v)}
                className="w-full px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <CreditCard size={14} className="text-slate-500" />
                  بيانات وثيقة الهوية وملاحظات إضافية (اختياري — تُترك منقطة إن لم تُملأ)
                </span>
                <ChevronDown
                  size={15}
                  className={`transition-transform ${showIdSection ? 'rotate-180' : ''}`}
                />
              </button>

              {showIdSection && (
                <div className="p-3.5 space-y-3 bg-white border-t border-slate-200">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        نوع ورقم وثيقة الهوية
                      </label>
                      <input
                        type="text"
                        value={form.IdDocument}
                        onChange={(e) => updateField('IdDocument', e.target.value)}
                        placeholder="مثال: ب.ت.و 102938..."
                        className="w-full h-9 px-2.5 border border-slate-200 rounded-lg text-xs outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        المسلمة في (تاريخ)
                      </label>
                      <input
                        type="date"
                        value={form.IdDocumentDate}
                        onChange={(e) => updateField('IdDocumentDate', e.target.value)}
                        className="w-full h-9 px-2.5 border border-slate-200 rounded-lg text-xs font-mono outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        بـ (مكان الإصدار)
                      </label>
                      <input
                        type="text"
                        value={form.IdDocumentPlace}
                        onChange={(e) => updateField('IdDocumentPlace', e.target.value)}
                        placeholder="مثال: الشلف"
                        className="w-full h-9 px-2.5 border border-slate-200 rounded-lg text-xs outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      ملاحظات داخلية في السجل (لا تُطبع على الوثيقة)
                    </label>
                    <input
                      type="text"
                      value={form.Notes}
                      onChange={(e) => updateField('Notes', e.target.value)}
                      placeholder="ملاحظة اختيارية..."
                      className="w-full h-9 px-2.5 border border-slate-200 rounded-lg text-xs outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Left Pane: Live 2-Page A4 Preview */}
          {showPreview && (
            <div className="flex flex-1 flex-col bg-slate-100/90 lg:overflow-auto p-4 custom-scrollbar">
              <div className="text-center text-xs font-semibold text-slate-500 mb-3">
                معاينة حية للوثيقة الرسمية — الوجه الأول (أمر بمهمة) + الوجه الثاني (ملحق تنفيذ التنقل)
              </div>
              <div className="flex flex-col items-center">
                <div
                  style={{
                    transform: 'scale(0.60)',
                    transformOrigin: 'top center',
                    marginBottom: 'calc((297mm * 2 + 24px) * (0.60 - 1))',
                  }}
                >
                  <MissionOrderDocument
                    order={livePreviewOrder}
                    pageGap="24px"
                    showShadow={true}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
          >
            إلغاء
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSubmit(false)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-emerald-600 bg-white hover:bg-emerald-50 text-emerald-700 text-sm font-bold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loading && savingMode === 'save' ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Save size={16} />
              )}
              <span>{isEdit ? 'حفظ التعديلات' : 'حفظ فقط'}</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => handleSubmit(true)}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loading && savingMode === 'print' ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Printer size={16} />
              )}
              <span>{isEdit ? 'حفظ وطباعة' : 'حفظ وطباعة الوثيقة'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
