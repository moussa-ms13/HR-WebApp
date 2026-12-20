import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Loader2,
  Printer,
  Save,
  Lock,
  ChevronDown,
  CreditCard,
  Clock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import MissionOrderService from '../../services/missionOrderService';
import { refreshMissionOrders } from '../../utils/cacheManager';
import { useToast } from '../../components/ui/Toast';
import CascadingEmployeeSelector from '../../components/common/CascadingEmployeeSelector';
import MissionOrderPreviewPane from '../../components/MissionOrders/MissionOrderPreviewPane';
import { printMissionOrderInIframe } from '../../components/MissionOrders/printMissionOrder';
import {
  extractPureTime,
  extractPeriod,
  periodForTime,
  composeTimeText,
  deriveShortPlace,
  suggestAnnexDestination,
  buildMissionDaysList,
  parseMissionNotes,
  serializeMissionNotes,
  TIME_PERIODS,
  MAX_TRAVEL_GRID_DAYS,
} from '../../components/MissionOrders/missionOrderUtils';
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

const DEP_TIME_PRESETS = ['05:00', '08:00'];
const RET_TIME_PRESETS = ['16:30', '17:00', '22:00'];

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
  const { user, hasPermission } = useAuth();
  const canPrint =
    user?.role === 'Admin' ||
    (hasPermission('checkBoxMissionOrders') && hasPermission('checkBoxPrint'));
  const isEdit = Boolean(record?.Id);

  const [loading, setLoading] = useState(false);
  const [savingMode, setSavingMode] = useState(null); // 'save' | 'print' | null
  const [error, setError] = useState('');
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [orderNumberTouched, setOrderNumberTouched] = useState(false);
  const [showIdSection, setShowIdSection] = useState(false);
  const [transportChoice, setTransportChoice] = useState('سيارة إدارية');
  const [customTransport, setCustomTransport] = useState('');

  // Structured time states (cleanly feeding both Page 1 "05:00 سا صباحا" and Page 2 pure "05:00")
  const [depHHMM, setDepHHMM] = useState('');
  const [depPeriod, setDepPeriod] = useState('صباحا');
  const [retHHMM, setRetHHMM] = useState('');
  const [retPeriod, setRetPeriod] = useState('مساءا');

  // Page-2 Annex destination settings (auto-derived until manually edited; attestation place is always blank)
  const [annexDestMode, setAnnexDestMode] = useState('pair'); // 'pair' | 'direct'
  const [annexDirectLabel, setAnnexDirectLabel] = useState('داخل ولاية الشلف');
  const [annexShortFrom, setAnnexShortFrom] = useState('الشلف');
  const [annexShortTo, setAnnexShortTo] = useState('');
  const [annexModeTouched, setAnnexModeTouched] = useState(false);
  const [annexDirectTouched, setAnnexDirectTouched] = useState(false);
  const [annexFromTouched, setAnnexFromTouched] = useState(false);
  const [annexToTouched, setAnnexToTouched] = useState(false);
  const [internalNote, setInternalNote] = useState('');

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
    ReturnDate: todayStr,
    IdDocument: '',
    IdDocumentDate: '',
    IdDocumentPlace: '',
    SignatoryTitle: 'المدير',
    PrefillTravelGrid: false,
    IssueDate: todayStr,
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

      const dTime = extractPureTime(record.DepartureTime);
      setDepHHMM(dTime);
      setDepPeriod(extractPeriod(record.DepartureTime, dTime));

      const rTime = extractPureTime(record.ReturnTime);
      setRetHHMM(rTime);
      setRetPeriod(extractPeriod(record.ReturnTime, rTime) || 'مساءا');

      const parsedNotes = parseMissionNotes(record.Notes);
      setInternalNote(parsedNotes.note);

      const suggested = suggestAnnexDestination(
        record.DepartureLocation,
        record.Destination,
        emp?.Province
      );
      setAnnexDestMode(parsedNotes.annex.mode || suggested.mode);
      setAnnexDirectLabel(
        parsedNotes.annex.direct || suggested.directLabel || 'داخل ولاية الشلف'
      );
      setAnnexShortFrom(parsedNotes.annex.from || suggested.from || 'الشلف');
      setAnnexShortTo(parsedNotes.annex.to || suggested.to);
      setAnnexModeTouched(Boolean(parsedNotes.annex.mode));
      setAnnexDirectTouched(Boolean(parsedNotes.annex.direct));
      setAnnexFromTouched(Boolean(parsedNotes.annex.from));
      setAnnexToTouched(Boolean(parsedNotes.annex.to));

      const hasIdDoc = Boolean(
        record.IdDocument ||
          record.IdDocumentDate ||
          record.IdDocumentPlace ||
          parsedNotes.note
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
        ReturnDate: toIsoDateInput(record.ReturnDate) || todayStr,
        IdDocument: record.IdDocument || '',
        IdDocumentDate: toIsoDateInput(record.IdDocumentDate) || '',
        IdDocumentPlace: record.IdDocumentPlace || '',
        SignatoryTitle: record.SignatoryTitle || 'المدير',
        PrefillTravelGrid: Boolean(record.PrefillTravelGrid),
        IssueDate: toIsoDateInput(record.IssueDate) || todayStr,
      });
    } else {
      const initEmp = preSelectedEmployee || null;
      setSelectedEmployee(initEmp);
      setOrderNumberTouched(false);
      setShowIdSection(false);
      setTransportChoice('سيارة إدارية');
      setCustomTransport('');
      setDepHHMM('');
      setDepPeriod('صباحا');
      setRetHHMM('');
      setRetPeriod('مساءا');

      const unitStr = initEmp ? resolveEmployeeDirectorate(initEmp) : '';
      const rankStr = initEmp ? resolveEmployeeDisplayPosition(initEmp) : '';
      const depLoc = unitStr || DEFAULT_DEPARTURE;

      setAnnexDestMode('pair');
      setAnnexDirectLabel('داخل ولاية الشلف');
      setAnnexShortFrom(deriveShortPlace(depLoc, initEmp?.Province) || 'الشلف');
      setAnnexShortTo('');
      setAnnexModeTouched(false);
      setAnnexDirectTouched(false);
      setAnnexFromTouched(false);
      setAnnexToTouched(false);
      setInternalNote('');

      setForm({
        OrderNumber: '',
        OrderYear: currentYear,
        IssuerTitle: DEFAULT_ISSUER,
        EmployeeRankSnapshot: rankStr,
        EmployeeUnitSnapshot: unitStr,
        DepartureLocation: depLoc,
        Destination: '',
        MissionSubject: 'مهمة إدارية',
        DepartureDate: todayStr,
        ReturnDate: todayStr,
        IdDocument: '',
        IdDocumentDate: '',
        IdDocumentPlace: '',
        SignatoryTitle: 'المدير',
        PrefillTravelGrid: false,
        IssueDate: todayStr,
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
      const nextDepLoc = unitStr || DEFAULT_DEPARTURE;
      setForm((prev) => ({
        ...prev,
        EmployeeRankSnapshot: rankStr,
        EmployeeUnitSnapshot: unitStr,
        DepartureLocation: nextDepLoc,
      }));
      if (!annexFromTouched) {
        setAnnexShortFrom(deriveShortPlace(nextDepLoc, emp.Province) || 'الشلف');
      }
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
    if (key === 'DepartureLocation' && !annexFromTouched) {
      setAnnexShortFrom(
        deriveShortPlace(val, selectedEmployee?.Province) || 'الشلف'
      );
    }
    if (key === 'Destination') {
      const suggested = suggestAnnexDestination(
        form.DepartureLocation,
        val,
        selectedEmployee?.Province
      );
      if (!annexModeTouched) {
        setAnnexDestMode(suggested.mode);
      }
      if (!annexDirectTouched) {
        setAnnexDirectLabel(suggested.directLabel);
      }
      if (!annexToTouched) {
        setAnnexShortTo(suggested.to);
      }
    }
  };

  const dayPlan = buildMissionDaysList(
    form.DepartureDate,
    form.ReturnDate,
    MAX_TRAVEL_GRID_DAYS
  );

  const composedDepTime = composeTimeText(depHHMM, depPeriod);
  const composedRetTime = composeTimeText(retHHMM, retPeriod);
  const serializedNotes = serializeMissionNotes(
    internalNote,
    form.PrefillTravelGrid
      ? {
          mode: annexDestMode,
          direct: annexDirectLabel,
          from: annexShortFrom,
          to: annexShortTo,
        }
      : {}
  );

  // Live 1:1 WYSIWYG preview order object
  const livePreviewOrder = {
    Employee: selectedEmployee,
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
    DepartureTime: composedDepTime,
    ReturnDate: form.ReturnDate,
    ReturnTime: composedRetTime,
    IdDocument: form.IdDocument,
    IdDocumentDate: form.IdDocumentDate,
    IdDocumentPlace: form.IdDocumentPlace,
    SignatoryTitle: form.SignatoryTitle,
    PrefillTravelGrid: form.PrefillTravelGrid,
    AnnexDestMode: annexDestMode,
    AnnexDirectLabel: annexDirectLabel,
    AnnexShortFrom: annexShortFrom,
    AnnexShortTo: annexShortTo,
    Notes: serializedNotes,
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
      DepartureTime: composedDepTime || null,
      ReturnDate: form.ReturnDate,
      ReturnTime: composedRetTime || null,
      IdDocument: form.IdDocument.trim() || null,
      IdDocumentDate: form.IdDocumentDate || null,
      IdDocumentPlace: form.IdDocumentPlace.trim() || null,
      SignatoryTitle: form.SignatoryTitle || 'المدير',
      PrefillTravelGrid: Boolean(form.PrefillTravelGrid),
      Notes: serializedNotes,
    };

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
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[1440px] h-[94vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Slim Header: Title on Right, Close (×) on Left */}
        <div className="px-5 py-3.5 bg-white border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <h2 className="text-base font-bold text-slate-800 truncate">
            {isEdit
              ? `تعديل أمر بمهمة رقم ${record.OrderNumber}/${record.OrderYear}`
              : 'إصدار أمر بمهمة جديد (Ordre de Mission)'}
          </h2>

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            title="إغلاق"
          >
            <X size={20} />
          </button>
        </div>

        {/* Workspace Body: Right Document-Aligned Form + Left 1:1 Scaled A4 Studio Preview */}
        <div className="flex-1 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden min-h-0">
          {/* Right Pane: Streamlined 3-Section Form */}
          <div className="w-full lg:w-[46%] xl:w-[44%] border-b lg:border-b-0 lg:border-l border-slate-200 lg:overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar shrink-0 lg:shrink bg-white">
            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {error}
              </div>
            )}

            {/* ── Section 1: الموظف والترقيم ── */}
            <div className="p-3.5 rounded-xl border border-slate-200/90 bg-slate-50/40 space-y-3">
              <div className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-md bg-emerald-100 text-emerald-700 inline-flex items-center justify-center text-[11px]">
                  1
                </span>
                <span>الموظف والترقيم الرسمي</span>
              </div>

              <CascadingEmployeeSelector
                isOpen={isOpen}
                selectedEmployee={selectedEmployee}
                onSelectEmployee={handleEmployeePick}
                locked={Boolean(record || preSelectedEmployee)}
                lockedEmployee={record?.Employee || preSelectedEmployee}
                label="الموظف المأمور بالمهمة"
                required={true}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    المنصب / الرتبة بالوثيقة
                  </label>
                  <input
                    type="text"
                    value={form.EmployeeRankSnapshot}
                    onChange={(e) => updateField('EmployeeRankSnapshot', e.target.value)}
                    placeholder="يُملأ تلقائياً من ملف الموظف..."
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    التابع(ة) لـ
                  </label>
                  <input
                    type="text"
                    value={form.EmployeeUnitSnapshot}
                    onChange={(e) => updateField('EmployeeUnitSnapshot', e.target.value)}
                    placeholder="المديرية / المفتشية / المحافظة..."
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    رقم الأمر <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.OrderNumber}
                    onChange={(e) => {
                      setOrderNumberTouched(true);
                      updateField('OrderNumber', e.target.value);
                    }}
                    placeholder="تلقائي..."
                    className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-mono focus:border-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    السنة <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={2020}
                    max={2100}
                    value={form.OrderYear}
                    onChange={(e) => updateField('OrderYear', e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-mono focus:border-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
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
                    className={`w-full h-9 px-2 border rounded-lg text-xs font-mono outline-none transition-colors ${
                      isIssueDateLocked
                        ? 'bg-amber-50 border-amber-300 text-amber-900 cursor-not-allowed'
                        : 'bg-white border-slate-200 focus:border-emerald-500'
                    }`}
                  />
                </div>
              </div>

              {isIssueDateLocked && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                  <Lock size={13} className="shrink-0 text-amber-600" />
                  <span>مقفل — مرّ أكثر من 3 أيام على الإنشاء</span>
                </div>
              )}
            </div>

            {/* ── Section 2: بيانات الأمر بالمهمة (الوجه الأول) ── */}
            <div className="p-3.5 rounded-xl border border-slate-200/90 bg-white space-y-3">
              <div className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-md bg-emerald-100 text-emerald-700 inline-flex items-center justify-center text-[11px]">
                  2
                </span>
                <span>بيانات الأمر بالمهمة (الوجه الأول)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    الذهاب من <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.DepartureLocation}
                    onChange={(e) => updateField('DepartureLocation', e.target.value)}
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg text-xs focus:border-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    الوجهة (إلى) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.Destination}
                    onChange={(e) => updateField('Destination', e.target.value)}
                    placeholder="مثال: ولاية الجزائر / الجزائر العاصمة..."
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg text-xs focus:border-emerald-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    الموضوع الكامل للمهمة <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.MissionSubject}
                    onChange={(e) => updateField('MissionSubject', e.target.value)}
                    placeholder="مهمة إدارية"
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg text-xs focus:border-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    وسيلة النقل <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={transportChoice}
                    onChange={(e) => setTransportChoice(e.target.value)}
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg text-xs bg-white focus:border-emerald-500 outline-none"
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
                      className="mt-2 w-full h-8 px-3 border border-slate-200 rounded-lg text-xs focus:border-emerald-500 outline-none"
                    />
                  )}
                </div>
              </div>

              {/* Structured Departure & Return Date + Time Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* Departure Date + Time */}
                <div className="p-2.5 rounded-xl bg-slate-50/90 border border-slate-200/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-700">
                      تاريخ الذهاب <span className="text-red-500">*</span>
                    </label>
                    <div className="flex items-center gap-1">
                      {DEP_TIME_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setDepHHMM(preset);
                            setDepPeriod('صباحا');
                          }}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border transition-colors cursor-pointer ${
                            depHHMM === preset
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                      {depHHMM && (
                        <button
                          type="button"
                          onClick={() => setDepHHMM('')}
                          className="px-1.5 py-0.5 rounded text-[10px] text-slate-400 hover:text-red-600 cursor-pointer"
                          title="مسح التوقيت"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>

                  <input
                    type="date"
                    value={form.DepartureDate}
                    onChange={(e) => {
                      const nextDep = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        DepartureDate: nextDep,
                        ReturnDate:
                          prev.ReturnDate && prev.ReturnDate < nextDep
                            ? nextDep
                            : prev.ReturnDate,
                      }));
                    }}
                    className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-mono focus:border-emerald-500 outline-none"
                  />

                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <input
                        type="time"
                        value={depHHMM}
                        onChange={(e) => {
                          const v = e.target.value;
                          setDepHHMM(v);
                          if (v) setDepPeriod(periodForTime(v));
                        }}
                        className="w-full h-8 px-2 bg-white border border-slate-200 rounded-lg text-xs font-mono focus:border-emerald-500 outline-none"
                      />
                    </div>
                    <select
                      value={depPeriod}
                      disabled={!depHHMM}
                      onChange={(e) => setDepPeriod(e.target.value)}
                      className="h-8 px-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 disabled:opacity-50 outline-none"
                    >
                      {TIME_PERIODS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Return Date + Time */}
                <div className="p-2.5 rounded-xl bg-slate-50/90 border border-slate-200/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-700">
                      تاريخ الرجوع <span className="text-red-500">*</span>
                    </label>
                    <div className="flex items-center gap-1">
                      {RET_TIME_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setRetHHMM(preset);
                            setRetPeriod('مساءا');
                          }}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border transition-colors cursor-pointer ${
                            retHHMM === preset
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                      {retHHMM && (
                        <button
                          type="button"
                          onClick={() => setRetHHMM('')}
                          className="px-1.5 py-0.5 rounded text-[10px] text-slate-400 hover:text-red-600 cursor-pointer"
                          title="مسح التوقيت"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>

                  <input
                    type="date"
                    min={form.DepartureDate || undefined}
                    value={form.ReturnDate}
                    onChange={(e) => updateField('ReturnDate', e.target.value)}
                    className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-mono focus:border-emerald-500 outline-none"
                  />

                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <input
                        type="time"
                        value={retHHMM}
                        onChange={(e) => {
                          const v = e.target.value;
                          setRetHHMM(v);
                          if (v) setRetPeriod(periodForTime(v));
                        }}
                        className="w-full h-8 px-2 bg-white border border-slate-200 rounded-lg text-xs font-mono focus:border-emerald-500 outline-none"
                      />
                    </div>
                    <select
                      value={retPeriod}
                      disabled={!retHHMM}
                      onChange={(e) => setRetPeriod(e.target.value)}
                      className="h-8 px-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 disabled:opacity-50 outline-none"
                    >
                      {TIME_PERIODS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {(composedDepTime || composedRetTime) && (
                <div className="flex items-center gap-2 text-[11px] text-slate-500 px-1">
                  <Clock size={12} className="text-emerald-600 shrink-0" />
                  <span>
                    الصيغة المطبوعة: {composedDepTime ? `الذهاب (${composedDepTime})` : ''}
                    {composedDepTime && composedRetTime ? ' • ' : ''}
                    {composedRetTime ? `الرجوع (${composedRetTime})` : ''}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    صفة الآمر بالمهمة (إن السيد/ة)
                  </label>
                  <input
                    type="text"
                    value={form.IssuerTitle}
                    onChange={(e) => updateField('IssuerTitle', e.target.value)}
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg text-xs focus:border-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    الموقّع أسفل الوثيقة
                  </label>
                  <div className="grid grid-cols-2 gap-2 h-9">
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
            </div>

            {/* ── Section 3: الملحق الخلفي (الصفحة 2) ووثيقة الهوية ── */}
            <div className="p-3.5 rounded-xl border border-slate-200/90 bg-slate-50/40 space-y-3">
              <div className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-md bg-emerald-100 text-emerald-700 inline-flex items-center justify-center text-[11px]">
                  3
                </span>
                <span>الملحق الخلفي (الصفحة 2) ووثيقة الهوية</span>
              </div>

              <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/90 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.PrefillTravelGrid}
                  onChange={(e) => updateField('PrefillTravelGrid', e.target.checked)}
                  className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                />
                <span className="text-xs font-semibold text-slate-800">
                  تعبئة بيانات الملحق (جدول تنفيذ التنقل والإشهاد) تلقائياً
                </span>
              </label>

              {form.PrefillTravelGrid && (
                <div className="p-3 rounded-xl bg-white border border-emerald-200/80 space-y-2.5">
                  {/* Destination Mode Toggle: من / إلى vs نص مباشر */}
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-100 border border-slate-200/80">
                    <button
                      type="button"
                      onClick={() => {
                        setAnnexModeTouched(true);
                        setAnnexDestMode('pair');
                      }}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                        annexDestMode === 'pair'
                          ? 'bg-white text-emerald-700 shadow-xs border border-slate-200/70'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      من / إلى
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAnnexModeTouched(true);
                        setAnnexDestMode('direct');
                        if (!annexDirectLabel.trim()) {
                          setAnnexDirectLabel('داخل ولاية الشلف');
                        }
                      }}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                        annexDestMode === 'direct'
                          ? 'bg-white text-emerald-700 shadow-xs border border-slate-200/70'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      نص مباشر (مثال: داخل ولاية الشلف)
                    </button>
                  </div>

                  {annexDestMode === 'pair' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          من (مختصر للجدول)
                        </label>
                        <input
                          type="text"
                          name="mo_annex_short_from"
                          autoComplete="off"
                          value={annexShortFrom}
                          onChange={(e) => {
                            setAnnexFromTouched(true);
                            setAnnexShortFrom(e.target.value);
                          }}
                          placeholder="الشلف"
                          className="w-full h-8 px-2.5 border border-slate-200 rounded-lg text-xs focus:border-emerald-500 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          إلى (مختصر للجدول)
                        </label>
                        <input
                          type="text"
                          name="mo_annex_short_to"
                          autoComplete="off"
                          value={annexShortTo}
                          onChange={(e) => {
                            setAnnexToTouched(true);
                            setAnnexShortTo(e.target.value);
                          }}
                          placeholder="الجزائر"
                          className="w-full h-8 px-2.5 border border-slate-200 rounded-lg text-xs focus:border-emerald-500 outline-none"
                        />
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        نص خانة «الوجهات» في الجدول
                      </label>
                      <input
                        type="text"
                        name="mo_annex_direct_label"
                        autoComplete="off"
                        value={annexDirectLabel}
                        onChange={(e) => {
                          setAnnexDirectTouched(true);
                          setAnnexDirectLabel(e.target.value);
                        }}
                        placeholder="داخل ولاية الشلف"
                        className="w-full h-8 px-2.5 border border-slate-200 rounded-lg text-xs focus:border-emerald-500 outline-none"
                      />
                    </div>
                  )}

                  {/* Concise Live Per-Day Row Indicator */}
                  <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50/80 border border-emerald-200/70 text-[11px] font-semibold text-emerald-800 flex items-center justify-between gap-2">
                    <span>
                      {dayPlan.days.length <= 1
                        ? `سيتم ملء سطر واحد تلقائياً (${dayPlan.days[0] || '—'})`
                        : `سيتم ملء ${dayPlan.days.length} أسطر تلقائياً (سطر لكل يوم)`}
                      {dayPlan.isCapped ? ` — الحد الأقصى ${MAX_TRAVEL_GRID_DAYS} أيام` : ''}
                    </span>
                    {dayPlan.days.length > 1 && (
                      <span className="font-mono text-[10px] text-emerald-700" dir="ltr">
                        {dayPlan.days[0]} → {dayPlan.days[dayPlan.days.length - 1]}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Collapsible Identity Document Card */}
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <button
                  type="button"
                  onClick={() => setShowIdSection((v) => !v)}
                  className="w-full px-3 py-2.5 bg-white hover:bg-slate-50 flex items-center justify-between text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <CreditCard size={14} className="text-slate-500" />
                    بيانات وثيقة الهوية وملاحظات داخلية (اختياري)
                  </span>
                  <ChevronDown
                    size={15}
                    className={`transition-transform ${showIdSection ? 'rotate-180' : ''}`}
                  />
                </button>

                {showIdSection && (
                  <div className="p-3 space-y-2.5 bg-slate-50/50 border-t border-slate-200">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          نوع/رقم الوثيقة
                        </label>
                        <input
                          type="text"
                          value={form.IdDocument}
                          onChange={(e) => updateField('IdDocument', e.target.value)}
                          placeholder="تُترك منقطة إن فرغت"
                          className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-xs outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          المسلمة في
                        </label>
                        <input
                          type="date"
                          value={form.IdDocumentDate}
                          onChange={(e) => updateField('IdDocumentDate', e.target.value)}
                          className="w-full h-8 px-2 bg-white border border-slate-200 rounded-lg text-xs font-mono outline-none focus:border-emerald-500"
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
                          className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-xs outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        ملاحظة داخلية في السجل (لا تُطبع على الوثيقة)
                      </label>
                      <input
                        type="text"
                        value={internalNote}
                        onChange={(e) => setInternalNote(e.target.value)}
                        placeholder="ملاحظة اختيارية..."
                        className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-xs outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Left Pane: True 1:1 ResizeObserver Scaled A4 Studio Preview */}
          <MissionOrderPreviewPane order={livePreviewOrder} />
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
          >
            إلغاء
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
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

            {canPrint && (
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
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
