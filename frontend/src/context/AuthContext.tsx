import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User } from '../types';
import { authApi } from '../services/api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoadingAuth: boolean;
  login: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  register: (data: {
    full_name: string;
    email: string;
    password: string;
    role: 'OPERATOR' | 'AMBULANCE_DRIVER';
  }) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => {
    const saved = localStorage.getItem('roadguard_token');
    if (!saved || saved.startsWith('demo_token')) return null;
    return saved;
  });
  const [user, setUser] = useState<User | null>(() => {
    const savedToken = localStorage.getItem('roadguard_token');
    const savedUserRaw = localStorage.getItem('roadguard_user');
    if (!savedToken || savedToken.startsWith('demo_token') || !savedUserRaw) return null;
    try {
      return JSON.parse(savedUserRaw) as User;
    } catch {
      return null;
    }
  });
  const [isLoadingAuth, setIsLoadingAuth] = useState<boolean>(() => {
    const savedToken = localStorage.getItem('roadguard_token');
    const savedUserRaw = localStorage.getItem('roadguard_user');
    if (!savedToken || savedToken.startsWith('demo_token')) return false;
    return !savedUserRaw;
  });

  useEffect(() => {
    const verifySession = async () => {
      const savedToken = localStorage.getItem('roadguard_token');
      if (!savedToken || savedToken.startsWith('demo_token')) {
        localStorage.removeItem('roadguard_token');
        localStorage.removeItem('roadguard_user');
        setUser(null);
        setToken(null);
        setIsLoadingAuth(false);
        return;
      }

      try {
        const resp = await authApi.me();
        setUser(resp.data);
        setToken(savedToken);
        localStorage.setItem('roadguard_user', JSON.stringify(resp.data));
      } catch (err: any) {
        const status = err?.response?.status;
        if (status === 401 || status === 403 || !localStorage.getItem('roadguard_user')) {
          localStorage.removeItem('roadguard_token');
          localStorage.removeItem('roadguard_user');
          setUser(null);
          setToken(null);
        }
      } finally {
        setIsLoadingAuth(false);
      }
    };

    verifySession();
  }, []);

  const login = async (identifier: string, password: string) => {
    try {
      const resp = await authApi.login(identifier.trim(), password);
      const { access_token, user: loggedUser } = resp.data;
      localStorage.setItem('roadguard_token', access_token);
      localStorage.setItem('roadguard_user', JSON.stringify(loggedUser));
      setToken(access_token);
      setUser(loggedUser);
      return { ok: true };
    } catch (err: any) {
      const msg = err?.response?.data?.detail || 'Invalid email/username or password';
      return { ok: false, error: msg };
    }
  };

  const register = async (data: {
    full_name: string;
    email: string;
    password: string;
    role: 'OPERATOR' | 'AMBULANCE_DRIVER';
  }) => {
    try {
      const resp = await authApi.register(data);
      const { access_token, user: newUser } = resp.data;
      localStorage.setItem('roadguard_token', access_token);
      localStorage.setItem('roadguard_user', JSON.stringify(newUser));
      setToken(access_token);
      setUser(newUser);
      return { ok: true };
    } catch (err: any) {
      const msg = err?.response?.data?.detail || 'Registration failed. Please check your details.';
      return { ok: false, error: msg };
    }
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('roadguard_token');
    localStorage.removeItem('roadguard_user');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!user && !!token,
        isLoadingAuth,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
