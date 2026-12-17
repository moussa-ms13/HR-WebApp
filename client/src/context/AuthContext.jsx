import React, { createContext, useContext, useState, useEffect } from 'react';
import apiClient from '../services/apiClient';

const AuthContext = createContext();

export const useAuth = () => {
  return useContext(AuthContext);
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // On mount, check if user exists in local storage and sync live permissions from /auth/me
    const storedUser = localStorage.getItem('user');
    const storedToken = localStorage.getItem('token');

    if (storedUser && storedToken) {
      try {
        setUser(JSON.parse(storedUser));
      } catch (_) {}
      apiClient
        .get('/auth/me')
        .then((res) => {
          const freshUser = res.data?.data?.user;
          if (freshUser) {
            localStorage.setItem('user', JSON.stringify(freshUser));
            setUser(freshUser);
          }
        })
        .catch(() => {});
    }
    setLoading(false);
  }, []);

  const login = async (userName, password) => {
    try {
      const response = await apiClient.post('/auth/login', { userName, password });
      
      if (response.data.success) {
        const { token, user: userData } = response.data.data;
        
        localStorage.setItem('user', JSON.stringify(userData));
        localStorage.setItem('token', token);
        setUser(userData);
        
        return { success: true };
      }
      return { success: false, message: 'فشل تسجيل الدخول' };
    } catch (error) {
      console.error('Login error:', error);
      const is401 = error.response?.status === 401;
      const message = is401
        ? (error.response?.data?.message || 'اسم المستخدم أو كلمة المرور غير صحيحة، يرجى المحاولة مرة أخرى')
        : (error.response?.data?.message || 'حدث خطأ أثناء الاتصال بالخادم');
      return { success: false, message, isAuthError: is401 };
    }
  };

  const logout = () => {
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    setUser(null);
    window.location.href = '/login';
  };

  // Helper to check permissions. Admin bypasses all checks.
  const hasPermission = (permissionKey) => {
    if (!user) return false;
    if (user.role === 'Admin' || user.Role === 'Admin') return true;
    const checkKey = (k) => {
      if (k === 'checkBoxMissionOrders') {
        return Boolean(
          user.permissions?.checkBoxMissionOrders === true ||
            user.checkBoxMissionOrders === true ||
            user.CheckBoxMissionOrders === true
        );
      }
      return user.permissions?.[k] === true;
    };
    if (Array.isArray(permissionKey)) {
      return permissionKey.some(checkKey);
    }
    return checkKey(permissionKey);
  };

  const value = {
    user,
    login,
    logout,
    hasPermission,
    loading
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
