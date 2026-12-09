import React, { useState } from 'react';
import { sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import {
  AlertCircle,
  CalendarRange,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { auth } from '../firebase/config';
import { mapFirebaseError } from '../firebase/cloudService';

interface LoginScreenProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ theme, onToggleTheme }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMsg('Vui lòng nhập đầy đủ Email và Mật khẩu.');
      return;
    }

    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, trimmedEmail, password);
    } catch (err) {
      setErrorMsg(mapFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg('Nhập địa chỉ Email của bạn vào ô bên trên rồi nhấn "Quên mật khẩu" để nhận liên kết đặt lại.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setInfoMsg(`Đã gửi email đặt lại mật khẩu tới ${trimmedEmail}. Vui lòng kiểm tra hộp thư (hoặc thư rác).`);
    } catch (err) {
      setErrorMsg(mapFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <button
        type="button"
        className="btn btn-icon login-theme-btn"
        onClick={onToggleTheme}
        title={theme === 'light' ? 'Chuyển giao diện tối' : 'Chuyển giao diện sáng'}
      >
        {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
      </button>

      <div className="login-card">
        <div className="login-brand">
          <span className="login-brand-icon">
            <CalendarRange size={24} />
          </span>
          <div>
            <h1 className="login-title">SmartTKB Studio</h1>
            <p className="login-subtitle">Hệ thống Xếp & Tối ưu Thời Khóa Biểu Trường Học</p>
          </div>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="login-email">Email tài khoản</label>
            <div className="login-input-wrap">
              <Mail size={15} className="login-input-icon" />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                autoFocus
                className="input login-input"
                placeholder="truonghoc@domain.edu.vn"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading}
              />
            </div>
          </div>

          <div className="field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label htmlFor="login-password">Mật khẩu</label>
              <button
                type="button"
                className="login-link-btn"
                onClick={handleResetPassword}
                disabled={loading}
              >
                Quên mật khẩu?
              </button>
            </div>
            <div className="login-input-wrap">
              <Lock size={15} className="login-input-icon" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                className="input login-input"
                style={{ paddingRight: 38 }}
                placeholder="Nhập mật khẩu được cấp..."
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
              />
              <button
                type="button"
                className="login-eye-btn"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="login-alert error" role="alert">
              <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="login-alert success" role="status">
              <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{infoMsg}</span>
            </div>
          )}

          <button
            id="btn-login-submit"
            type="submit"
            className="btn btn-primary login-submit"
            disabled={loading}
          >
            <LogIn size={16} />
            <span>{loading ? 'Đang xác thực...' : 'Đăng nhập & Đồng bộ dữ liệu'}</span>
          </button>
        </form>

        <div className="login-footer-notes">
          <div className="login-note-row">
            <ShieldCheck size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <span>Tài khoản và mật khẩu do quản trị viên cấp và quản lý trực tiếp trên hệ thống Firebase.</span>
          </div>
          <div className="login-note-row">
            <Cloud size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <span>Mỗi tài khoản có không gian lưu trữ thời khóa biểu độc lập, tự động đồng bộ đa thiết bị.</span>
          </div>
          <div style={{ marginTop: 6, textAlign: 'center' }}>
            <a
              href="./huong-dan.html"
              target="_blank"
              rel="noreferrer"
              className="login-link-btn"
              style={{ textDecoration: 'none', fontSize: 12.5 }}
            >
              📘 Xem Hướng dẫn sử dụng cho người mới bắt đầu →
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
