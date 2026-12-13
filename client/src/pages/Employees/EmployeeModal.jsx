import React, { useState, useEffect, useRef } from 'react';
import { refreshEmployees } from '../../utils/cacheManager';
import { X, Save, Loader2, Camera, Trash2, Image as ImageIcon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  getAllowedProvinces,
  formatProvincialDirectorate,
  resolveDirectorateOnProvinceChange,
} from '../../utils/constants';
import EmployeeService from '../../services/employeeService';
import { getAssetUrl } from '../../utils/employeeUtils';
import apiClient from '../../services/apiClient';
import { useToast } from '../../components/ui/Toast';
import WorkplaceTreePicker from '../../components/common/WorkplaceTreePicker';

const EmployeeModal = ({ isOpen, onClose, employee, onSuccess }) => {
  const { user } = useAuth();
  const toast = useToast();
  const allowedProvinces = getAllowedProvinces(user);
  const isEdit = !!employee;

  const [loading, setLoading] = useState(false);
  const [isFetchingDetails, setIsFetchingDetails] = useState(false);
  const [jobTitles, setJobTitles] = useState([]);
  const [error, setError] = useState('');

  // Tabs State
  const [activeTab, setActiveTab] = useState('personal');

  // Profile Image State
  const photoInputRef = useRef(null);
  const [profileImageFile, setProfileImageFile] = useState(null);
  const [profileImagePreview, setProfileImagePreview] = useState(null);
  const [removeExistingImage, setRemoveExistingImage] = useState(false);

  const initialFormData = {
    Name: '', LastName: '', LastNameFr: '', NameFr: '', DateOfBirth: '', isBirthDatePresumed: false, birthYear: '', PlaceOfBirth: '',
    Gender: '', MaritalStatus: '',
    NumberOfChildren: 0, PhoneNumber: '', Address: '', Email: '',
    NIN: '', SIS: '',
    Province: allowedProvinces.length > 0 ? allowedProvinces[0] : '',
    Directorate: '', AssignedPosition: '',
    JobTitleId: '', Degree: 0,
    InstallationDate: new Date().toISOString().split('T')[0],
    LastDegreeDate: '',
    PositionDate: '',
    EmployeeStatus: 'مرسم',
    ConfirmationDate: new Date().toISOString().split('T')[0],
    isProfileComplete: false
  };

  // Helper: format date to YYYY-MM-DD for HTML date inputs, ignoring invalid dates and 1900 sentinel dates
  const formatDateForInput = (d) => {
    if (!d) return '';
    if (typeof d === 'string') {
      const trimmed = d.trim();
      if (trimmed.startsWith('1900') || trimmed.startsWith('0000') || trimmed.startsWith('0001')) return '';
      const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
      if (match) {
        const year = parseInt(match[1].slice(0, 4), 10);
        if (year <= 1900) return '';
        return match[1];
      }
    }
    try {
      const date = new Date(d);
      if (isNaN(date.getTime()) || date.getFullYear() <= 1900) return '';
      return date.toISOString().split('T')[0];
    } catch {
      return '';
    }
  };

  const isContractualJob = (job) => {
    if (!job) return false;
    const cat = job.EmploymentCategory || '';
    return (
      cat.includes('متعاقد') ||
      ['متعاقدون بدوام كلي', 'متعاقدون بدوام جزئي', 'متعاقدين بدوام كلي', 'متعاقدين بدوام جزئي'].includes(cat.trim())
    );
  };

  // Helper: build form state from employee data
  const buildFormDataFromEmployee = (emp) => {
    const job = jobTitles.find(j => String(j.Id) === String(emp.JobTitleId)) || emp.JobTitle;
    const isContr = isContractualJob(job) || emp.EmployeeStatus === 'متعاقد';
    const formattedDob = formatDateForInput(emp.DateOfBirth);
    const presumedDob = Boolean(emp.IsBirthDatePresumed || emp.isBirthDatePresumed);
    const extractedYear = formattedDob ? formattedDob.slice(0, 4) : '';
    return {
      ...initialFormData,
      ...emp,
      LastNameFr: emp.LastNameFr || '',
      NameFr: emp.NameFr || '',
      Directorate: formatProvincialDirectorate(emp.Directorate, emp.Province),
      Gender: emp.Gender && emp.Gender !== 'غير محدد' ? emp.Gender : '',
      MaritalStatus: emp.MaritalStatus && emp.MaritalStatus !== 'غير محدد' ? emp.MaritalStatus : (emp.FamilyStatus && emp.FamilyStatus !== 'غير محدد' ? emp.FamilyStatus : ''),
      isProfileComplete: emp.IsProfileComplete || emp.isProfileComplete || false,
      JobTitleId: emp.JobTitleId ?? '',
      Degree: emp.Degree ?? 0,
      NumberOfChildren: emp.NumberOfChildren || 0,
      DateOfBirth: formattedDob,
      isBirthDatePresumed: presumedDob,
      birthYear: extractedYear,
      InstallationDate: formatDateForInput(emp.InstallationDate),
      LastDegreeDate: formatDateForInput(emp.LastDegreeDate),
      AssignedPosition: isContr ? '' : (emp.AssignedPosition || ''),
      PositionDate: isContr ? '' : formatDateForInput(emp.PositionDate),
      ConfirmationDate: isContr ? '' : formatDateForInput(emp.ConfirmationDate),
      EmployeeStatus: isContr ? 'متعاقد' : (emp.EmployeeStatus === 'متربص' ? 'متربص' : 'مرسم'),
    };
  };

  const [formData, setFormData] = useState(initialFormData);

  useEffect(() => {
    let isMounted = true;

    const initializeModal = async () => {
      if (!isOpen) return;

      fetchJobTitles();
      setProfileImageFile(null);
      setRemoveExistingImage(false);
      setError('');
      setActiveTab('personal'); // Reset tab on open

      const empId = employee?.Id || employee?.id;

      if (isEdit && empId) {
        // Fast initial populate from prop
        setFormData(buildFormDataFromEmployee(employee));
        setProfileImagePreview(employee.ProfileImagePath ? getAssetUrl(employee.ProfileImagePath) : null);

        // Fetch full employee database record
        setIsFetchingDetails(true);
        try {
          const res = await EmployeeService.getById(empId);
          const fullData = res?.data || res;
          if (isMounted && fullData) {
            setFormData(buildFormDataFromEmployee(fullData));
            if (fullData.ProfileImagePath) {
              setProfileImagePreview(getAssetUrl(fullData.ProfileImagePath));
            }
          }
        } catch (err) {
          console.error("Failed to fetch full employee details", err);
          if (isMounted) {
            setError(err.response?.data?.message || 'فشل تحميل بيانات الموظف الكاملة');
          }
        } finally {
          if (isMounted) {
            setIsFetchingDetails(false);
          }
        }
      } else {
        setFormData(initialFormData);
        setProfileImagePreview(null);
        setIsFetchingDetails(false);
      }
    };

    initializeModal();

    return () => {
      isMounted = false;
    };
  }, [isOpen, employee]);

  const fetchJobTitles = async () => {
    try {
      const res = await apiClient.get('/job-titles');
      if (res.data.success) {
        setJobTitles(res.data.data);
      }
    } catch (err) {
      console.error("Failed to fetch job titles", err);
    }
  };

  const handleGenderChange = (e) => {
    const newGender = e.target.value;
    setFormData(prev => {
      let newMaritalStatus = prev.MaritalStatus;
      if (newGender === 'أنثى') {
        if (newMaritalStatus === 'أعزب') newMaritalStatus = 'عزباء';
        else if (newMaritalStatus === 'متزوج') newMaritalStatus = 'متزوجة';
        else if (newMaritalStatus === 'مطلق') newMaritalStatus = 'مطلقة';
        else if (newMaritalStatus === 'أرمل') newMaritalStatus = 'أرملة';
      } else if (newGender === 'ذكر') {
        if (newMaritalStatus === 'عزباء') newMaritalStatus = 'أعزب';
        else if (newMaritalStatus === 'متزوجة') newMaritalStatus = 'متزوج';
        else if (newMaritalStatus === 'مطلقة') newMaritalStatus = 'مطلق';
        else if (newMaritalStatus === 'أرملة') newMaritalStatus = 'أرمل';
      }
      return {
        ...prev,
        Gender: newGender,
        MaritalStatus: newMaritalStatus,
      };
    });
  };

  const handleChange = (e) => {
    const { name, value, type } = e.target;
    setFormData(prev => {
      const updated = { ...prev, [name]: type === 'number' ? Number(value) : value };

      // Cascading Rules
      if (name === 'JobTitleId') {
        const job = jobTitles.find(j => String(j.Id) === String(value));
        const prevJob = jobTitles.find(j => String(j.Id) === String(prev.JobTitleId));
        if (job && isContractualJob(job)) {
          updated.EmployeeStatus = 'متعاقد';
          updated.ConfirmationDate = '';
          updated.AssignedPosition = '';
          updated.PositionDate = '';
        } else if (job && !isContractualJob(job) && prevJob && isContractualJob(prevJob) && updated.EmployeeStatus === 'متعاقد') {
          updated.EmployeeStatus = 'مرسم';
        }
      }
      if (name === 'MaritalStatus' && (value === 'أعزب' || value === 'عزباء')) {
        updated.NumberOfChildren = 0;
      }
      if (name === 'Province') {
        updated.Directorate =
          value === prev.Province
            ? prev.Directorate
            : resolveDirectorateOnProvinceChange(prev.Directorate, value);
      }
      if (name === 'EmployeeStatus') {
        if (value === 'متربص') {
          updated.ConfirmationDate = '';
        } else if (value === 'متعاقد') {
          updated.ConfirmationDate = '';
          updated.AssignedPosition = '';
          updated.PositionDate = '';
        }
      }
      if (name === 'Degree' && Number(value) === 0) {
        updated.LastDegreeDate = updated.InstallationDate;
      }

      return updated;
    });
  };

  const handleLastNameFrChange = (e) => {
    setFormData(prev => ({ ...prev, LastNameFr: e.target.value.toUpperCase() }));
  };

  const handleNameFrChange = (e) => {
    setFormData(prev => ({ ...prev, NameFr: e.target.value }));
  };

  const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
  const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/pjpeg', 'image/png', 'image/webp']);
  const ALLOWED_IMAGE_EXT_RE = /\.(jpe?g|png|webp)$/i;

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.has(file.type) && !ALLOWED_IMAGE_EXT_RE.test(file.name)) {
      toast.warning('صيغة الصورة غير مدعومة. يرجى اختيار صورة بصيغة JPG أو PNG أو WEBP.');
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      toast.warning('حجم الصورة يتجاوز الحد الأقصى المسموح به (5 ميغابايت).');
      return;
    }

    if (profileImagePreview && profileImagePreview.startsWith('blob:')) {
      URL.revokeObjectURL(profileImagePreview);
    }
    setRemoveExistingImage(false);
    setProfileImageFile(file);
    setProfileImagePreview(URL.createObjectURL(file));
  };

  const handleRemoveImage = () => {
    if (profileImagePreview && profileImagePreview.startsWith('blob:')) {
      URL.revokeObjectURL(profileImagePreview);
    }
    setProfileImageFile(null);
    setProfileImagePreview(null);
    setRemoveExistingImage(true);
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      if (!formData.Name || !formData.LastName || !formData.Province) {
        throw new Error('يرجى ملء الحقول الإجبارية (الاسم، اللقب، الولاية)');
      }
      if (!formData.Directorate) {
        throw new Error('يرجى اختيار مكان التعيين من القائمة الشجرية');
      }

      const curJob = jobTitles.find(j => String(j.Id) === String(formData.JobTitleId));
      const isContr = (curJob && isContractualJob(curJob)) || formData.EmployeeStatus === 'متعاقد';

      let normalizedDob = formData.DateOfBirth || null;
      if (formData.isBirthDatePresumed) {
        const cleanYear = String(formData.birthYear || formData.DateOfBirth || '').trim().slice(0, 4);
        if (!/^\d{4}$/.test(cleanYear) || Number(cleanYear) < 1930 || Number(cleanYear) > 2015) {
          throw new Error('يرجى إدخال سنة ميلاد صحيحة من 4 أرقام (بين 1930 و 2015) لتاريخ الميلاد المميز');
        }
        normalizedDob = `${cleanYear}-01-01`;
      }

      const payload = {
        ...formData,
        Gender: formData.Gender || '',
        MaritalStatus: formData.MaritalStatus || '',
        FamilyStatus: formData.MaritalStatus || '',
        JobTitleId: Number(formData.JobTitleId) || 0,
        Degree: Number(formData.Degree) || 0,
        NumberOfChildren: Number(formData.NumberOfChildren) || 0,
        IsProfileComplete: formData.isProfileComplete || false,
        DateOfBirth: normalizedDob,
        IsBirthDatePresumed: Boolean(formData.isBirthDatePresumed),
        InstallationDate: formData.InstallationDate || null,
        LastDegreeDate: formData.LastDegreeDate || null,
        ConfirmationDate: isContr ? null : (formData.ConfirmationDate || null),
        AssignedPosition: isContr ? '' : (formData.AssignedPosition || ''),
        PositionDate: isContr || !formData.AssignedPosition ? null : (formData.PositionDate || null),
      };

      let savedEmployeeId = null;

      // 1. Save Text Data
      if (isEdit) {
        const empId = employee.Id || employee.id;
        await EmployeeService.update(empId, payload);
        savedEmployeeId = empId;
      } else {
        const result = await EmployeeService.create(payload);
        savedEmployeeId = result.Id || result.data?.Id || result.id;
      }

      // 2. Upload or Delete Profile Image if changed
      if (profileImageFile && savedEmployeeId) {
        const imgData = new FormData();
        imgData.append('profileImage', profileImageFile);
        await EmployeeService.uploadProfileImage(savedEmployeeId, imgData);
      } else if (isEdit && removeExistingImage && savedEmployeeId) {
        await EmployeeService.deleteProfileImage(savedEmployeeId);
      }

      // Invalidate related employee and dashboard SWR caches non-blockingly so modal closes instantly
      refreshEmployees(savedEmployeeId);

      if (typeof onSuccess === 'function') {
        await onSuccess(savedEmployeeId);
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'حدث خطأ أثناء حفظ البيانات';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const getMaritalOptions = () => {
    const baseOptions = formData.Gender === 'أنثى'
      ? ['عزباء', 'متزوجة', 'مطلقة', 'أرملة']
      : ['أعزب', 'متزوج', 'مطلق', 'أرمل'];
    if (formData.MaritalStatus && !baseOptions.includes(formData.MaritalStatus) && formData.MaritalStatus !== 'غير محدد') {
      return [formData.MaritalStatus, ...baseOptions];
    }
    return baseOptions;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 font-sans" dir="rtl">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-5xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50 rounded-t-xl">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold text-slate-800">
              {isEdit ? 'تعديل بيانات الموظف' : 'إضافة موظف جديد'}
            </h2>
            {isFetchingDetails && (
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                <Loader2 size={12} className="animate-spin text-emerald-600" />
                جاري جلب البيانات...
              </span>
            )}
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto custom-scrollbar flex-1 relative">
          {error && (
            <div className="mb-6 p-4 bg-red-50 text-red-700 border-r-4 border-red-500 rounded text-sm font-medium">
              {error}
            </div>
          )}

          {isFetchingDetails && (
            <div className="mb-6 p-3 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-sm font-medium flex items-center justify-center gap-2 animate-pulse">
              <Loader2 size={18} className="animate-spin text-emerald-600" />
              <span>جاري استرجاع تفاصيل الموظف الكاملة وتحديث الحقول...</span>
            </div>
          )}

          <form id="employeeForm" onSubmit={handleSubmit} className="space-y-8">
            <fieldset disabled={isFetchingDetails} className="space-y-8 contents">

              {/* Tab Headers */}
              <div className="flex border-b border-slate-200 mb-6">
                {[
                  { id: 'personal', label: 'المعلومات الشخصية' },
                  { id: 'professional', label: 'المعلومات المهنية' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-4 py-2 font-medium text-sm transition-colors border-b-2 ${
                      activeTab === tab.id
                        ? 'border-emerald-600 text-emerald-600'
                        : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Personal Info Tab */}
              {activeTab === 'personal' && (
                <div className="flex flex-col md:flex-row gap-8">
                  {/* Image Upload Area */}
                  <div className="flex flex-col items-center shrink-0 w-full md:w-48 space-y-3">
                    <div className="relative group">
                      <div
                        onClick={() => photoInputRef.current?.click()}
                        className="w-32 h-32 rounded-full border-4 border-white shadow-md overflow-hidden bg-slate-100 flex items-center justify-center relative cursor-pointer"
                        title="تغيير الصورة الشخصية"
                      >
                        {profileImagePreview ? (
                          <img src={profileImagePreview} alt="Profile" className="w-full h-full object-cover" />
                        ) : (
                          <ImageIcon size={40} className="text-slate-300" />
                        )}
                        <div className="absolute inset-0 bg-slate-900/45 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white select-none">
                          <Camera size={20} />
                          <span className="text-[11px] font-semibold mt-1">
                            {profileImagePreview ? 'تغيير الصورة' : 'اختيار صورة'}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => photoInputRef.current?.click()}
                        title="تغيير الصورة الشخصية"
                        className="absolute bottom-0 left-0 w-8 h-8 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white border-2 border-white shadow-md flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                      >
                        <Camera size={14} />
                      </button>
                    </div>

                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageSelect}
                      className="hidden"
                    />

                    <div className="w-full flex flex-col items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => photoInputRef.current?.click()}
                        className="w-full py-1.5 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Camera size={14} className="text-emerald-600" />
                        <span>{profileImagePreview ? 'تغيير الصورة' : 'رفع صورة شخصية'}</span>
                      </button>

                      {profileImagePreview && (
                        <button
                          type="button"
                          onClick={handleRemoveImage}
                          className="w-full py-1 px-3 rounded-lg text-red-600 hover:bg-red-50 text-xs font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          <Trash2 size={13} />
                          <span>إزالة الصورة</span>
                        </button>
                      )}

                      <span className="text-[10px] text-slate-400 text-center">
                        JPG, PNG, WEBP (حد أقصى 5MB)
                      </span>
                    </div>
                  </div>

                  {/* Personal Info */}
                  <div className="flex-1">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">اللقب <span className="text-red-500">*</span></label>
                        <input type="text" name="LastName" value={formData.LastName} onChange={handleChange} required className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">الاسم <span className="text-red-500">*</span></label>
                        <input type="text" name="Name" value={formData.Name} onChange={handleChange} required className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" />
                      </div>

                      {/* French Names */}
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">اللقب بالفرنسية (Nom)</label>
                        <input
                          type="text"
                          name="LastNameFr"
                          dir="ltr"
                          value={formData.LastNameFr || ''}
                          onChange={handleLastNameFrChange}
                          placeholder="NOM EN FRANÇAIS"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm uppercase font-semibold text-slate-800 tracking-wide"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">الاسم بالفرنسية (Prénom)</label>
                        <input
                          type="text"
                          name="NameFr"
                          dir="ltr"
                          value={formData.NameFr || ''}
                          onChange={handleNameFrChange}
                          placeholder="Prénom en français"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm font-semibold text-slate-800 tracking-wide"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">الجنس</label>
                        <select name="Gender" value={formData.Gender || ''} onChange={handleGenderChange} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white">
                          <option value="">— اختر الجنس —</option>
                          <option value="ذكر">ذكر</option>
                          <option value="أنثى">أنثى</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">الحالة العائلية</label>
                        <select name="MaritalStatus" value={formData.MaritalStatus || ''} onChange={handleChange} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white">
                          <option value="">— اختر الحالة العائلية —</option>
                          {getMaritalOptions().map(opt => <option key={opt} value={opt}>{opt}</option>)}
                        </select>
                      </div>
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label className="block text-sm font-medium text-slate-700">تاريخ الميلاد</label>
                          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={Boolean(formData.isBirthDatePresumed)}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setFormData((prev) => {
                                  const yr =
                                    prev.birthYear ||
                                    (prev.DateOfBirth ? String(prev.DateOfBirth).slice(0, 4) : '');
                                  return {
                                    ...prev,
                                    isBirthDatePresumed: checked,
                                    birthYear: yr,
                                    DateOfBirth:
                                      checked && /^\d{4}$/.test(yr)
                                        ? `${yr}-01-01`
                                        : prev.DateOfBirth,
                                  };
                                });
                              }}
                              className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                            />
                            <span>تاريخ ميلاد مميز (السنة فقط)</span>
                          </label>
                        </div>

                        {formData.isBirthDatePresumed ? (
                          <div className="relative flex items-center">
                            <input
                              type="text"
                              inputMode="numeric"
                              dir="ltr"
                              placeholder="مثال: 1974"
                              maxLength={4}
                              value={formData.birthYear || ''}
                              onChange={(e) => {
                                const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                                setFormData((prev) => ({
                                  ...prev,
                                  birthYear: digits,
                                  DateOfBirth: digits.length === 4 ? `${digits}-01-01` : '',
                                }));
                              }}
                              className="w-full px-3 py-2 border border-emerald-300 bg-emerald-50/30 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm font-semibold text-right pl-24"
                            />
                            {/^\d{4}$/.test(formData.birthYear || '') && (
                              <span className="absolute left-2 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 pointer-events-none">
                                مميز {formData.birthYear}
                              </span>
                            )}
                          </div>
                        ) : (
                          <input
                            type="date"
                            name="DateOfBirth"
                            value={formData.DateOfBirth}
                            onChange={(e) => {
                              const val = e.target.value;
                              setFormData((prev) => ({
                                ...prev,
                                DateOfBirth: val,
                                birthYear: val ? val.slice(0, 4) : prev.birthYear,
                              }));
                            }}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                          />
                        )}
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">مكان الميلاد</label>
                        <input type="text" name="PlaceOfBirth" value={formData.PlaceOfBirth} onChange={handleChange} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">رقم التعريف الوطني (NIN)</label>
                        <input type="text" name="NIN" value={formData.NIN} onChange={handleChange} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">رقم الضمان الاجتماعي (SIS)</label>
                        <input type="text" name="SIS" value={formData.SIS} onChange={handleChange} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" />
                      </div>
                      {formData.MaritalStatus && formData.MaritalStatus !== 'أعزب' && formData.MaritalStatus !== 'عزباء' && (
                        <div>
                          <label className="block text-sm font-medium text-slate-700 mb-1">عدد الأولاد</label>
                          <input type="number" name="NumberOfChildren" value={formData.NumberOfChildren} onChange={handleChange} min="0" className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" />
                        </div>
                      )}
                      <div className="sm:col-span-2 lg:col-span-1">
                        <label className="block text-sm font-medium text-slate-700 mb-1">رقم الهاتف</label>
                        <input type="text" name="PhoneNumber" value={formData.PhoneNumber} onChange={handleChange} dir="ltr" className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm text-right" />
                      </div>
                      <div className="sm:col-span-2 lg:col-span-2">
                        <label className="block text-sm font-medium text-slate-700 mb-1">البريد الإلكتروني</label>
                        <input type="email" name="Email" value={formData.Email} onChange={handleChange} dir="ltr" className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm text-right" />
                      </div>
                      <div className="sm:col-span-2 lg:col-span-3">
                        <label className="block text-sm font-medium text-slate-700 mb-1">العنوان</label>
                        <input type="text" name="Address" value={formData.Address} onChange={handleChange} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Professional Info Tab */}
              {activeTab === 'professional' && (
                <div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 bg-slate-50 p-4 rounded-xl border border-slate-100">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">الولاية (مقر العمل) <span className="text-red-500">*</span></label>
                      <select name="Province" value={formData.Province} onChange={handleChange} required className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white">
                        <option value="" disabled>اختر الولاية...</option>
                        {allowedProvinces.map(prov => (
                          <option key={prov} value={prov}>{prov}</option>
                        ))}
                      </select>
                    </div>

                    {/* Tree-View Assignment */}
                    <div className="lg:col-span-2">
                      <label className="block text-sm font-medium text-slate-700 mb-1">مكان التعيين <span className="text-red-500">*</span></label>
                      <WorkplaceTreePicker
                        province={formData.Province}
                        value={formData.Directorate}
                        onChange={(place) => setFormData(prev => ({ ...prev, Directorate: place }))}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">الرتبة</label>
                      <select name="JobTitleId" value={formData.JobTitleId} onChange={handleChange} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white">
                        <option value="">بدون رتبة</option>
                        {jobTitles.map(job => (
                          <option key={job.Id} value={job.Id}>{job.RankName}</option>
                        ))}
                      </select>
                    </div>
                    {(() => {
                      const curJob = jobTitles.find(j => String(j.Id) === String(formData.JobTitleId));
                      const isContr = (curJob && isContractualJob(curJob)) || formData.EmployeeStatus === 'متعاقد';
                      if (isContr) return null;
                      return (
                        <>
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">المنصب العالي </label>
                            <input
                              type="text"
                              name="AssignedPosition"
                              value={formData.AssignedPosition}
                              onChange={handleChange}
                              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">تاريخ المنصب العالي</label>
                            <input
                              type="date"
                              name="PositionDate"
                              value={formData.PositionDate}
                              onChange={handleChange}
                              disabled={!formData.AssignedPosition || formData.AssignedPosition === 'لا شيء'}
                              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm disabled:bg-slate-100 disabled:cursor-not-allowed"
                            />
                          </div>
                        </>
                      );
                    })()}

                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">تاريخ التنصيب</label>
                      <input type="date" name="InstallationDate" value={formData.InstallationDate} onChange={handleChange} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">الدرجة</label>
                      <input type="number" name="Degree" value={formData.Degree} onChange={handleChange} min="0" className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">تاريخ آخر درجة</label>
                      <input type="date" name="LastDegreeDate" value={formData.LastDegreeDate} onChange={handleChange} disabled={Number(formData.Degree) === 0} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm disabled:bg-slate-100" />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">الحالة</label>
                      <select
                        name="EmployeeStatus"
                        value={formData.EmployeeStatus || 'مرسم'}
                        onChange={handleChange}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white"
                      >
                        <option value="مرسم">مرسم</option>
                        <option value="متربص">متربص</option>
                        <option value="متعاقد">متعاقد</option>
                      </select>
                    </div>
                    <div className="sm:col-span-1 lg:col-span-2">
                      <label className="block text-sm font-medium text-slate-700 mb-1">تاريخ التثبيت</label>
                      {(() => {
                        const curJob = jobTitles.find(j => String(j.Id) === String(formData.JobTitleId));
                        const isContr = (curJob && isContractualJob(curJob)) || formData.EmployeeStatus === 'متعاقد';
                        return (
                          <input
                            type="date"
                            name="ConfirmationDate"
                            value={formData.ConfirmationDate}
                            onChange={handleChange}
                            disabled={formData.EmployeeStatus === 'متربص' || isContr}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm disabled:bg-slate-100 disabled:cursor-not-allowed"
                          />
                        );
                      })()}
                    </div>
                  </div>
                </div>
              )}


              {/* Profile Completion Toggle */}
              <div className="mt-2">
                <div className="flex items-center justify-between p-4 rounded-lg border border-gray-200 bg-gray-50">
                  <div>
                    <p className="text-sm font-semibold text-gray-800">تم استكمال جميع وثائق الملف</p>
                    <p className="text-xs text-gray-500 mt-0.5">علّم هذا الخيار إذا كانت جميع الوثائق المطلوبة مرفقة ومكتملة</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, isProfileComplete: !prev.isProfileComplete }))}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-1 ${formData.isProfileComplete ? 'bg-emerald-500' : 'bg-gray-300'
                      }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${formData.isProfileComplete ? '-translate-x-5.5' : '-translate-x-0.5'
                        }`}
                    />
                  </button>
                </div>
              </div>

            </fieldset>
          </form>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-6 py-4 border-t border-slate-200 bg-slate-100 rounded-b-xl gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-white transition-colors font-medium text-sm bg-slate-50 shadow-sm"
          >
            إلغاء
          </button>
          <button
            type="submit"
            form="employeeForm"
            disabled={loading || isFetchingDetails}
            className="flex items-center px-8 py-2 text-white rounded-lg transition-colors font-medium shadow-sm text-sm disabled:opacity-70 cursor-pointer disabled:cursor-not-allowed"
            style={{ backgroundColor: '#105b38' }}
          >
            {loading ? (
              <Loader2 size={18} className="animate-spin ml-2" />
            ) : isFetchingDetails ? (
              <Loader2 size={18} className="animate-spin ml-2" />
            ) : (
              <Save size={18} className="ml-2" />
            )}
            {isEdit ? 'حفظ التعديلات' : 'إضافة الموظف'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default EmployeeModal;
