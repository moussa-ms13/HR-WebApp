import { mutate } from 'swr';

/**
 * Checks whether an SWR cache key (string, array, or object) matches a given pattern.
 */
export const matchSWRKey = (key, pattern) => {
  if (!key) return false;

  if (typeof pattern === 'function') {
    try {
      return Boolean(pattern(key));
    } catch {
      return false;
    }
  }

  if (pattern instanceof RegExp) {
    if (typeof key === 'string') return pattern.test(key);
    if (Array.isArray(key)) {
      return key.some((k) => typeof k === 'string' && pattern.test(k));
    }
    return false;
  }

  const strPattern = String(pattern);

  if (typeof key === 'string') {
    return key.includes(strPattern);
  }

  if (Array.isArray(key)) {
    return key.some((part) => typeof part === 'string' && part.includes(strPattern));
  }

  if (typeof key === 'object') {
    try {
      return JSON.stringify(key).includes(strPattern);
    } catch {
      return false;
    }
  }

  return false;
};

/**
 * Deduplicated single-pass SWR invalidation.
 * Coalesces rapid back-to-back invalidations within the same tick so saving a record
 * never triggers duplicate/aborted refetches on the active view.
 */
let pendingPatterns = new Set();
let pendingPromise = null;

export const invalidateResources = (
  resourcePatterns,
  data = undefined,
  opts = { revalidate: true }
) => {
  const patterns = Array.isArray(resourcePatterns) ? resourcePatterns : [resourcePatterns];

  // Custom data or non-default options execute directly
  if (data !== undefined || opts?.revalidate === false) {
    const unique = Array.from(new Set(patterns.filter(Boolean)));
    return mutate(
      (key) => unique.some((pattern) => matchSWRKey(key, pattern)),
      data,
      opts
    );
  }

  // Coalesce all default revalidations queued in the same microtask/tick into ONE SWR pass
  for (const p of patterns) {
    if (p) pendingPatterns.add(p);
  }

  if (!pendingPromise) {
    pendingPromise = Promise.resolve().then(() => {
      const merged = Array.from(pendingPatterns);
      pendingPatterns = new Set();
      pendingPromise = null;
      return mutate(
        (key) => merged.some((pattern) => matchSWRKey(key, pattern)),
        undefined,
        { revalidate: true }
      );
    });
  }

  return pendingPromise;
};

export const refreshEmployees = (employeeId = null) => {
  const patterns = [
    '/employees',
    '/api/employees',
    '/dashboard/stats',
    '/dashboard/employees-by-province',
    '/dashboard/user-kpis',
  ];

  if (employeeId) {
    patterns.push(
      `/employees/${employeeId}`,
      `/employee-careers/${employeeId}`,
      `/degrees/employee/${employeeId}`,
      `special-cases-${employeeId}`,
      `/employee-states/employee/${employeeId}`
    );
  }

  return invalidateResources(patterns);
};

export const refreshLeaves = (employeeId = null) => {
  const patterns = [
    '/employee-states',
    '/api/employee-states',
    '/leaves',
    '/api/leaves',
    '/leave-balances',
    '/api/leave-balances',
    '/dashboard/stats',
    '/dashboard/overdue-resumes',
    '/dashboard/resuming-soon',
    '/dashboard/user-kpis',
  ];

  if (employeeId) {
    patterns.push(
      `/employees/${employeeId}/summary`,
      `/employee-states/employee/${employeeId}`,
      `/leave-balances/employee/${employeeId}`
    );
  }

  return invalidateResources(patterns);
};

export const refreshSpecialCases = (employeeId = null) => {
  const patterns = [
    '/special-cases',
    '/api/special-cases',
    '/employee-states',
    '/api/employee-states',
    'special-cases',
    '/dashboard/stats',
    '/dashboard/overdue-resumes',
    '/dashboard/resuming-soon',
    '/dashboard/user-kpis',
  ];

  if (employeeId) {
    patterns.push(
      `special-cases-${employeeId}`,
      `/employees/${employeeId}/summary`
    );
  }

  return invalidateResources(patterns);
};

export const refreshJobTitles = () => {
  return invalidateResources(['/job-titles', '/api/job-titles', '/jobTitles']);
};

export const refreshUsers = () => {
  return invalidateResources(['/users', '/api/users']);
};

export const refreshDashboard = () => {
  return invalidateResources(['/dashboard', '/api/dashboard']);
};

export const refreshEmployeeFiles = (employeeId) => {
  if (!employeeId) return Promise.resolve();
  return invalidateResources([
    `/employees/${employeeId}/files`,
    `/employees/${employeeId}/summary`,
  ]);
};

export const refreshEmployeeCareer = (employeeId) => {
  const patterns = ['/job-titles', '/api/job-titles'];
  if (employeeId) {
    patterns.push(
      `/employee-careers/${employeeId}`,
      `/degrees/employee/${employeeId}`,
      `/employees/${employeeId}/summary`
    );
  }
  return invalidateResources(patterns);
};

export const refreshMissionOrders = (employeeId = null) => {
  const patterns = ['/mission-orders', '/api/mission-orders'];
  if (employeeId) {
    patterns.push(`mission-orders-${employeeId}`);
  }
  return invalidateResources(patterns);
};

export const refreshAll = () => {
  return mutate(() => true, undefined, { revalidate: true });
};
