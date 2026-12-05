import { Suspense, lazy, useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Download,
  FileSearch,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  Store,
  Upload,
  Users,
} from 'lucide-react';
import {
  adminApi,
  type AdminAuthStatus,
  type AdminOverviewData,
  type AdminRole,
  type AuditLogRow,
  type CandidateRow,
  type ManagedVendorRow,
  type ModerationReportRow,
} from '../lib/admin-api-client';
import { AdminLocationWorkspace } from '../components/AdminLocationWorkspace';
import { CATEGORY_TREE } from '../lib/binh-thanh-catalog';
import { BINH_THANH_MAP_ZONES } from '../lib/binh-thanh-map';
import { formatVnd } from '../lib/eligibility';
import { useInternalPreview } from '../lib/internal-preview-context';

const AdminAnalyticsWorkspace = lazy(() => import('../components/AdminAnalyticsWorkspace'));

type AdminTabId =
  | 'overview'
  | 'analytics'
  | 'candidates'
  | 'locations'
  | 'vendors'
  | 'reports'
  | 'audit'
  | 'users';

const ROLE_LABELS: Record<AdminRole, string> = {
  owner: 'Product Owner (Toàn quyền)',
  admin: 'Administrator (Quản trị)',
  editor: 'Data Editor (Chuẩn hóa & Import)',
  verifier: 'Field Verifier (Khảo sát & Vị trí)',
  moderator: 'Moderator (Kiểm duyệt báo cáo)',
  viewer: 'Viewer (Chỉ xem nội bộ)',
};

const GATE_CHECK_LABELS: Record<string, string> = {
  notBlocked: 'Không có cờ chặn (blocking_flag = false)',
  screeningClear: 'Sàng lọc an toàn đạt (screening_status = clear)',
  statusAllowed: 'Không bị tạm ngừng / từ chối / lưu trữ',
  verificationNotExpired: 'Còn trong hạn 7 ngày xác minh',
  hasVerificationRecord: 'Có biên bản xác minh thực địa hợp lệ',
  hasActiveConsent: 'Có đồng thuận công bố còn hiệu lực (hồ sơ + vị trí)',
  hasApprovedLocation: 'Có điểm bán được duyệt công bố',
  hasMenu: 'Có tối thiểu 1 món ăn khả dụng',
  noUnresolvedDuplicate: 'Không còn cờ nghi trùng chưa xử lý (duplicate_review)',
  noUnverifiedPublicMedia: 'Không có ảnh công khai thiếu quyền sử dụng / bị thu hồi',
};

export function AdminDashboardPage() {
  // Security rule: Bearer token & Internal Preview state live strictly in React Context memory (NEVER localStorage/sessionStorage)
  const {
    adminToken: token,
    adminUser: user,
    isInternalPreview,
    bannerText,
    previewCandidates,
    previewStatus,
    switchingMode,
    previewError,
    setAdminSession,
    toggleInternalPreview,
    logoutAdmin,
  } = useInternalPreview();
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  // Auth forms
  const [emailInput, setEmailInput] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [setupCodeInput, setSetupCodeInput] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);

  // Active operational tab & global feedback
  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [bannerMessage, setBannerMessage] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  // Module states
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [candidates, setCandidates] = useState<CandidateRow[]>([]);
  const [candidatesTotal, setCandidatesTotal] = useState(0);
  const [candSearch, setCandSearch] = useState('');
  const [candCategory, setCandCategory] = useState('all');
  const [candZone, setCandZone] = useState('all');
  const [candStatus, setCandStatus] = useState('all');
  const [candPage, setCandPage] = useState(1);
  const [candLimit, setCandLimit] = useState(50);
  const [inspectCandidate, setInspectCandidate] = useState<CandidateRow | null>(null);
  const [importSummary, setImportSummary] = useState<string | null>(null);

  const [vendors, setVendors] = useState<ManagedVendorRow[]>([]);
  const [selectedVendorId, setSelectedVendorId] = useState<string | null>(null);
  const [locLabel, setLocLabel] = useState('Điểm bán khảo sát thực địa');
  const [locAddress, setLocAddress] = useState('');
  const [locLandmark, setLocLandmark] = useState('');
  const [locPrecision, setLocPrecision] = useState('estimated_address');
  const [locLat, setLocLat] = useState('');
  const [locLng, setLocLng] = useState('');
  const [locSource, setLocSource] = useState('');
  const [locApproved, setLocApproved] = useState(true);

  const [consentEvidence, setConsentEvidence] = useState('');
  const [verifySource, setVerifySource] = useState('');
  const [verifyNote, setVerifyNote] = useState('');

  // Field Verification Workspace states (Menu / Schedule / Survey Media / Opt-in Device GPS)
  const [capturingGps, setCapturingGps] = useState(false);
  const [menuName, setMenuName] = useState('');
  const [menuMinPrice, setMenuMinPrice] = useState('25000');
  const [menuMaxPrice, setMenuMaxPrice] = useState('40000');
  const [menuUnit, setMenuUnit] = useState('phần');
  const [schedLocationId, setSchedLocationId] = useState('');
  const [schedWeekday, setSchedWeekday] = useState('1');
  const [schedStart, setSchedStart] = useState('07:00');
  const [schedEnd, setSchedEnd] = useState('21:00');
  const [schedSlot, setSchedSlot] = useState<'all' | 'morning' | 'lunch' | 'afternoon' | 'evening'>('all');
  const [mediaVisibility, setMediaVisibility] = useState<'internal_survey' | 'verification_evidence' | 'consent_document' | 'public_approved'>('internal_survey');
  const [mediaPath, setMediaPath] = useState('');
  const [mediaRightsSource, setMediaRightsSource] = useState('');
  const [mediaRightsVerified, setMediaRightsVerified] = useState(false);

  const [reports, setReports] = useState<ModerationReportRow[]>([]);
  const [modReasonById, setModReasonById] = useState<Record<string, string>>({});
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [adminUsers, setAdminUsers] = useState<
    Array<{
      id: string;
      email: string;
      display_name: string;
      role: AdminRole;
      is_active: number;
      created_at: string;
    }>
  >([]);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<AdminRole>('editor');

  const notify = useCallback((kind: 'success' | 'error', text: string) => {
    setBannerMessage({ kind, text });
  }, []);

  useEffect(() => {
    let active = true;
    adminApi
      .getAuthStatus()
      .then((status) => {
        if (active) setAuthStatus(status);
      })
      .catch((err) => {
        if (active) {
          setAuthError(
            err instanceof Error ? err.message : 'Không kết nối được máy chủ xác thực.'
          );
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadActiveTabData = useCallback(async () => {
    if (!token) return;
    setLoadingData(true);
    try {
      if (activeTab === 'overview') {
        const data = await adminApi.getOverview(token);
        setOverview(data);
      } else if (activeTab === 'candidates') {
        const res = await adminApi.getCandidates(token, {
          q: candSearch,
          category: candCategory,
          zone: candZone,
          status: candStatus,
          page: candPage,
          limit: candLimit,
        });
        setCandidates(res.items);
        setCandidatesTotal(res.total);
      } else if (activeTab === 'vendors') {
        const res = await adminApi.getVendors(token);
        setVendors(res.items);
        if (!selectedVendorId && res.items.length > 0) {
          setSelectedVendorId(res.items[0].id);
        }
      } else if (activeTab === 'reports') {
        const res = await adminApi.getReports(token);
        setReports(res.items);
      } else if (activeTab === 'audit') {
        const res = await adminApi.getAuditLogs(token);
        setAuditLogs(res.items);
      } else if (activeTab === 'users') {
        const res = await adminApi.getUsers(token);
        setAdminUsers(res.items);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi tải dữ liệu quản trị.');
    } finally {
      setLoadingData(false);
    }
  }, [token, activeTab, candSearch, candCategory, candZone, candStatus, candPage, candLimit, selectedVendorId, notify]);

  useEffect(() => {
    if (token) {
      void loadActiveTabData();
    }
  }, [token, loadActiveTabData]);

  const handleBootstrapOrLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmittingAuth(true);
    try {
      if (authStatus?.needsBootstrap) {
        const res = await adminApi.bootstrapOwner({
          email: emailInput,
          displayName: displayNameInput,
          password: passwordInput,
          setupCode: setupCodeInput.trim() || undefined,
        });
        setAdminSession(res.token, res.user);
        setAuthStatus({
          needsBootstrap: false,
          hasEnvBootstrap: false,
          bootstrapDisabled: false,
          requiresSetupCode: false,
          adminCount: 1,
        });
        setSetupCodeInput('');
        notify('success', 'Đã khởi tạo tài khoản Product Owner và đăng nhập an toàn.');
      } else {
        const res = await adminApi.login({
          email: emailInput,
          password: passwordInput,
        });
        setAdminSession(res.token, res.user);
        notify('success', `Đăng nhập thành công với vai trò ${res.user.role}.`);
      }
      setPasswordInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Xác thực thất bại.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleToggleInternalPreview = async (enabled: boolean) => {
    const ok = await toggleInternalPreview(enabled);
    if (ok) {
      notify(
        'success',
        enabled
          ? 'Đã bật Chế độ xem nội bộ trên toàn bộ 127 hồ sơ ứng viên (Real Pilot vẫn đang khóa).'
          : 'Đã chuyển về Public Demo Mode (18 địa điểm mô phỏng).'
      );
      void loadActiveTabData();
    } else {
      notify('error', previewError ?? 'Không thể chuyển Chế độ xem nội bộ.');
    }
  };

  const handleLogout = async () => {
    await logoutAdmin();
    setOverview(null);
    setCandidates([]);
    setVendors([]);
    setReports([]);
    setAuditLogs([]);
    setBannerMessage(null);
  };

  const handleRunImport = async (mode: 'dry-run' | 'execute') => {
    if (!token) return;
    try {
      const res = await adminApi.runImport(token, mode);
      setImportSummary(
        `[${res.dryRun ? 'DRY-RUN' : 'EXECUTE'} · ${res.batchCode}] Nguồn: ${res.totalSourceRows} | Hợp lệ: ${res.validRows} | Cần rà soát: ${res.needsReviewRows} | Nghi trùng: ${res.duplicateFlaggedRows} | Đã nhập mới: ${res.importedRows} | Bỏ qua trùng: ${res.skippedDuplicateRows} | Tổng ứng viên: ${res.totalCandidatesAfter}`
      );
      notify(
        'success',
        res.dryRun
          ? 'Chạy thử (Dry-run) pipeline làm sạch dữ liệu thành công — chưa ghi thay đổi.'
          : 'Đã thực thi import idempotent thành công (0 bản ghi tự công bố).'
      );
      void loadActiveTabData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi chạy import.');
    }
  };

  const handlePromoteCandidate = async (candidate: CandidateRow) => {
    if (!token) return;
    try {
      const res = await adminApi.promoteCandidate(token, candidate.id);
      setSelectedVendorId(res.vendorId);
      notify(
        'success',
        `Đã đưa "${candidate.normalizedName}" vào quy trình xác minh (${res.status}). Chuyển sang tab "Xác minh & Công bố" để khảo sát.`
      );
      void loadActiveTabData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Không chuyển được ứng viên.');
    }
  };

  const handleCandidateStatus = async (id: string, nextStatus: string) => {
    if (!token) return;
    try {
      await adminApi.updateCandidate(token, id, { candidateStatus: nextStatus });
      notify('success', `Đã cập nhật trạng thái ứng viên → ${nextStatus}.`);
      void loadActiveTabData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi cập nhật ứng viên.');
    }
  };

  const selectedVendor = vendors.find((v) => v.id === selectedVendorId) ?? vendors[0] ?? null;

  const handleAddLocation = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !selectedVendor) return;
    try {
      await adminApi.addLocation(token, selectedVendor.id, {
        locationLabel: locLabel,
        addressText: locAddress,
        landmarkHint: locLandmark,
        zoneCode: 'ftu_d5',
        precisionLevel: locPrecision,
        lat: locLat.trim() ? Number(locLat) : null,
        lng: locLng.trim() ? Number(locLng) : null,
        verificationSource: locSource,
        isPublicApproved: locApproved,
      });
      notify('success', 'Đã lưu điểm bán mới vào cơ sở dữ liệu.');
      setLocAddress('');
      setLocLandmark('');
      setLocLat('');
      setLocLng('');
      setLocSource('');
      void loadActiveTabData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi lưu điểm bán.');
    }
  };

  const handleRecordConsent = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !selectedVendor) return;
    try {
      await adminApi.recordConsent(token, selectedVendor.id, {
        scopeProfile: true,
        scopeLocation: true,
        scopeMedia: true,
        scopeStory: false,
        evidenceRef: consentEvidence,
        validDays: 90,
      });
      setConsentEvidence('');
      notify('success', 'Đã ghi nhận đồng thuận công bố hợp lệ (90 ngày).');
      void loadActiveTabData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi ghi nhận đồng thuận.');
    }
  };

  const handleVerifyVendor = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !selectedVendor) return;
    try {
      const res = await adminApi.verifyVendor(token, selectedVendor.id, {
        verificationSource: verifySource,
        evidenceNote: verifyNote,
        outcome: 'verified',
        screeningStatus: 'clear',
        freshnessDays: 7,
      });
      setVerifySource('');
      setVerifyNote('');
      notify(
        'success',
        res.publicationGate.eligible
          ? 'Đã ghi biên bản xác minh (hạn 7 ngày) — Hồ sơ đã đạt đủ điều kiện Publication Gate!'
          : `Đã ghi biên bản xác minh. Còn thiếu: ${res.publicationGate.failedChecks.join(', ')}`
      );
      void loadActiveTabData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi xác minh hồ sơ.');
    }
  };

  const handlePublishToggle = async (vendor: ManagedVendorRow) => {
    if (!token) return;
    try {
      if (vendor.status === 'published') {
        await adminApi.unpublishVendor(token, vendor.id, 'Quản trị viên gỡ công bố thủ công');
        notify('success', `Đã gỡ công bố "${vendor.name}" (chuyển về suspended).`);
      } else {
        await adminApi.publishVendor(token, vendor.id);
        notify('success', `Đã công bố "${vendor.name}" qua Backend Publication Gate.`);
      }
      void loadActiveTabData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Thao tác công bố bị từ chối.');
    }
  };

  const handleModerateReport = async (reportId: string, status: string) => {
    if (!token) return;
    const reason = (modReasonById[reportId] ?? '').trim();
    if (reason.length < 4) {
      notify('error', 'Vui lòng nhập lý do xử lý tối thiểu 4 ký tự trước khi cập nhật báo cáo.');
      return;
    }
    try {
      await adminApi.moderateReport(token, reportId, { status, moderationReason: reason });
      notify('success', `Đã cập nhật báo cáo → ${status} (ghi nhận vào Audit Log).`);
      void loadActiveTabData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi kiểm duyệt báo cáo.');
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    try {
      await adminApi.createUser(token, {
        email: newUserEmail,
        displayName: newUserName,
        password: newUserPassword,
        role: newUserRole,
      });
      setNewUserEmail('');
      setNewUserName('');
      setNewUserPassword('');
      notify('success', 'Đã tạo tài khoản quản trị thành viên mới.');
      void loadActiveTabData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Không tạo được tài khoản.');
    }
  };

  const handleCaptureDeviceGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      notify('error', 'Trình duyệt không hỗ trợ định vị thiết bị (Geolocation API).');
      return;
    }
    setCapturingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        const acc = Math.round(pos.coords.accuracy);
        const ts = new Date().toISOString().slice(0, 19).replace('T', ' ');
        setLocLat(lat);
        setLocLng(lng);
        // Never auto-promote to verified_point without manual verification & field evidence
        setLocPrecision('estimated_address');
        setLocSource(`Đo GPS thiết bị thực địa (${ts} UTC, sai số ±${acc}m — chờ xác minh verified_point)`);
        setCapturingGps(false);
        notify('success', `Đã điền tọa độ khảo sát (${lat}, ${lng}, ±${acc}m) ở mức estimated_address.`);
      },
      (err) => {
        setCapturingGps(false);
        notify('error', `Không lấy được tọa độ thiết bị: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 }
    );
  };

  const handleAddMenuItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !selectedVendor) return;
    try {
      await adminApi.addMenuItem(token, selectedVendor.id, {
        name: menuName,
        priceMinVnd: Number(menuMinPrice),
        priceMaxVnd: Number(menuMaxPrice),
        priceUnitLabel: menuUnit,
      });
      setMenuName('');
      notify('success', 'Đã lưu món ăn & đơn vị giá khảo sát thực tế.');
      void loadActiveTabData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi thêm món ăn.');
    }
  };

  const handleAddSchedule = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !selectedVendor) return;
    const targetLocationId = schedLocationId || selectedVendor.locations[0]?.id;
    if (!targetLocationId) {
      notify('error', 'Cần có ít nhất 1 điểm bán trước khi thêm khung giờ mở bán.');
      return;
    }
    try {
      await adminApi.addSchedule(token, selectedVendor.id, {
        locationId: targetLocationId,
        weekdayIso: Number(schedWeekday),
        startLocal: schedStart,
        endLocal: schedEnd,
        slotLabel: schedSlot,
      });
      notify('success', 'Đã lưu lịch bán thực tế cho điểm bán.');
      void loadActiveTabData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi lưu lịch bán.');
    }
  };

  const handleAddMedia = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !selectedVendor) return;
    try {
      await adminApi.addMedia(token, selectedVendor.id, {
        visibility: mediaVisibility,
        storagePath: mediaPath,
        mimeType: 'image/jpeg',
        fileSizeBytes: 240_000,
        rightsSource: mediaRightsSource,
        rightsVerified: mediaRightsVerified,
      });
      setMediaPath('');
      setMediaRightsSource('');
      setMediaRightsVerified(false);
      notify('success', 'Đã ghi nhận ảnh khảo sát / tài liệu bằng chứng.');
      void loadActiveTabData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi lưu tệp media.');
    }
  };

  const handleCreateSqliteSnapshot = async () => {
    if (!token) return;
    try {
      const res = await adminApi.createSqliteSnapshot(token);
      notify(
        'success',
        `Đã tạo bản sao lưu SQLite nhất quán (${res.fileName}, ${Math.round(res.sizeBytes / 1024)} KB, integrity=${res.integrityOk ? 'OK' : 'FAIL'}, ${res.candidateCount} ứng viên).`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Không tạo được bản sao lưu SQLite.');
    }
  };

  const handleExportBackup = async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/admin/backup/export', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Không có quyền xuất bản sao lưu.');
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `goc-an-ngon-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify('success', 'Đã xuất bản sao lưu JSON (đã loại bỏ mật khẩu hash).');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi xuất sao lưu.');
    }
  };

  // =========================================================================
  // UNAUTHENTICATED GATE: FIRST-RUN OWNER SETUP OR ADMIN LOGIN
  // =========================================================================
  if (!token || !user) {
    return (
      <div className="bg-[#0D0B09] text-[#F5ECE0] min-h-[75vh] font-sans">
        <section className="max-w-xl mx-auto px-5 py-14 sm:py-20 space-y-6">
          <div className="flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#C8BBA8] hover:text-[#D89C42] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Về giao diện công khai</span>
            </Link>
            <span className="px-2.5 py-1 rounded-md bg-[#161310] border border-[#D89C42]/40 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D89C42]">
              RBAC Protected
            </span>
          </div>

          <div className="bg-[#161310] border border-[#F5ECE0]/14 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-[#D89C42]">
                <KeyRound className="w-5 h-5" aria-hidden="true" />
                <p className="text-[11px] font-bold uppercase tracking-[0.16em]">
                  GÓC ĂN NGON · Phase 5 Admin Operations
                </p>
              </div>
              <h1 className="font-display-preview text-[28px] sm:text-[32px] font-medium text-[#F5ECE0] leading-tight">
                {authStatus?.needsBootstrap
                  ? 'Thiết lập tài khoản Product Owner lần đầu'
                  : 'Đăng nhập Quản trị nội bộ'}
              </h1>
              <p className="text-[13.5px] text-[#B4A796] leading-[1.6]">
                {authStatus?.needsBootstrap
                  ? 'Chưa có tài khoản quản trị nào trên máy chủ. Hãy tạo tài khoản Product Owner đầu tiên (mật khẩu được băm bằng scrypt trên server; cổng khởi tạo sẽ tự khóa ngay sau khi tạo).'
                  : 'Dữ liệu ứng viên (127 hồ sơ), đồng thuận và quy trình công bố chỉ mở sau khi xác thực Bearer token và kiểm tra quyền RBAC tại máy chủ.'}
              </p>
            </div>

            {authLoading ? (
              <p className="text-[13px] text-[#9E9180]">Đang kiểm tra trạng thái xác thực...</p>
            ) : (
              <form onSubmit={handleBootstrapOrLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="admin-email" className="block text-[13px] font-semibold text-[#E6DDD0]">
                    Email quản trị
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="owner@gopgoc.vn"
                    className="w-full min-h-[44px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3.5 text-[14px] text-[#F5ECE0] placeholder:text-[#7E7366] focus:border-[#D89C42] focus:outline-none"
                  />
                </div>

                {authStatus?.needsBootstrap && (
                  <div className="space-y-1.5">
                    <label htmlFor="admin-name" className="block text-[13px] font-semibold text-[#E6DDD0]">
                      Tên hiển thị
                    </label>
                    <input
                      id="admin-name"
                      type="text"
                      required
                      minLength={2}
                      value={displayNameInput}
                      onChange={(e) => setDisplayNameInput(e.target.value)}
                      placeholder="Product Owner · Team GÓP GÓC"
                      className="w-full min-h-[44px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3.5 text-[14px] text-[#F5ECE0] placeholder:text-[#7E7366] focus:border-[#D89C42] focus:outline-none"
                    />
                  </div>
                )}

                {authStatus?.needsBootstrap && (
                  <div
                    data-testid="owner-bootstrap-security-notice"
                    className="p-3 rounded-xl bg-[#2B2110] border border-[#D89C42]/50 text-[12px] text-[#F6D38E] leading-[1.55]"
                  >
                    <strong>Lưu ý bảo mật trước khi chia sẻ link Demo:</strong> Product Owner cần khởi tạo tài khoản Owner (hoặc thiết lập <code className="font-mono">ADMIN_BOOTSTRAP_SETUP_CODE</code> / <code className="font-mono">ADMIN_BOOTSTRAP_PASSCODE</code>) trước khi gửi đường dẫn cho người ngoài, tránh việc người truy cập trước chiếm quyền Owner.
                  </div>
                )}

                {authStatus?.needsBootstrap && authStatus?.requiresSetupCode && (
                  <div className="space-y-1.5">
                    <label htmlFor="admin-setup-code" className="block text-[13px] font-semibold text-[#E6DDD0]">
                      Mã xác thực khởi tạo (Setup Code)
                    </label>
                    <input
                      id="admin-setup-code"
                      type="password"
                      required
                      value={setupCodeInput}
                      onChange={(e) => setSetupCodeInput(e.target.value)}
                      placeholder="Nhập ADMIN_BOOTSTRAP_SETUP_CODE"
                      className="w-full min-h-[44px] rounded-xl border border-[#D89C42]/45 bg-[#0D0B09] px-3.5 text-[14px] text-[#F5ECE0] placeholder:text-[#7E7366] focus:border-[#D89C42] focus:outline-none"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="admin-password" className="block text-[13px] font-semibold text-[#E6DDD0]">
                    Mật khẩu {authStatus?.needsBootstrap ? '(tối thiểu 8 ký tự)' : ''}
                  </label>
                  <input
                    id="admin-password"
                    type="password"
                    required
                    minLength={authStatus?.needsBootstrap ? 8 : 1}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[44px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3.5 text-[14px] text-[#F5ECE0] placeholder:text-[#7E7366] focus:border-[#D89C42] focus:outline-none"
                  />
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-[#9B2929]/20 border border-[#E06B6B]/45 text-[13px] text-[#FFB4B4]"
                  >
                    {authError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submittingAuth}
                  data-testid="admin-auth-submit"
                  className="w-full min-h-[46px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#D89C42] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {submittingAuth
                    ? 'Đang xác thực...'
                    : authStatus?.needsBootstrap
                    ? 'Khởi tạo Product Owner & Đăng nhập'
                    : 'Đăng nhập bảng điều khiển'}
                </button>
              </form>
            )}

            <div className="pt-4 border-t border-[#F5ECE0]/10 text-[12px] text-[#9E9180] leading-[1.6] space-y-1">
              <p>• Người dùng sinh viên khám phá quán ăn công khai không cần đăng nhập.</p>
              <p>• Token phiên quản trị chỉ giữ trong bộ nhớ tạm (không lưu localStorage/sessionStorage).</p>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // =========================================================================
  // AUTHENTICATED ADMIN OPERATIONS CONSOLE
  // =========================================================================
  return (
    <div className="bg-[#0D0B09] text-[#F5ECE0] font-sans min-h-[80vh]">
      <section className="max-w-[1320px] mx-auto px-5 sm:px-8 py-8 sm:py-12 space-y-6">
        {/* Top Operational Bar */}
        <div className="bg-[#161310] border border-[#D89C42]/40 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D89C42]">
              GÓC ĂN NGON · Phase 5 Admin Operations · RBAC Active
            </p>
            <h1 className="text-[24px] sm:text-[28px] font-bold text-[#F5ECE0]">
              Quản trị Dữ liệu, Xác minh &amp; Kiểm duyệt
            </h1>
            <p className="text-[13px] text-[#B4A796]">
              Đăng nhập: <strong className="text-[#F5ECE0]">{user.displayName}</strong> ({user.email}) · Vai trò:{' '}
              <code className="px-1.5 py-0.5 rounded bg-[#0D0B09] text-[#D89C42] font-mono text-[12px]">
                {user.role}
              </code>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadActiveTabData()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-full border border-[#F5ECE0]/20 text-[12.5px] font-medium text-[#E6DDD0] hover:border-[#D89C42] hover:text-[#D89C42] transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Làm mới</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCreateSqliteSnapshot()}
              data-testid="admin-sqlite-snapshot-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-full border border-[#D89C42]/45 text-[12.5px] font-medium text-[#D89C42] hover:bg-[#D89C42]/15 transition-colors cursor-pointer"
            >
              <Database className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Snapshot SQLite</span>
            </button>
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-full border border-[#F5ECE0]/20 text-[12.5px] font-medium text-[#E6DDD0] hover:border-[#D89C42] hover:text-[#D89C42] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Xuất Backup JSON</span>
            </button>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-full border border-[#F5ECE0]/20 text-[12.5px] font-medium text-[#E6DDD0] hover:border-[#D89C42] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Trang công khai</span>
            </Link>
            <button
              type="button"
              onClick={() => void handleLogout()}
              data-testid="admin-logout-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-full border border-[#E06B6B]/40 text-[12.5px] font-semibold text-[#FFB4B4] hover:bg-[#9B2929]/25 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>

        {/* Status Toast Banner */}
        {bannerMessage && (
          <div
            role="status"
            data-testid="admin-status-banner"
            className={`p-4 rounded-xl border text-[13.5px] flex items-center justify-between gap-3 ${
              bannerMessage.kind === 'success'
                ? 'bg-[#17281F] border-[#48BB78]/45 text-[#C6F6D5]'
                : 'bg-[#2C1515] border-[#E06B6B]/50 text-[#FFB4B4]'
            }`}
          >
            <span>{bannerMessage.text}</span>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              className="text-[12px] underline cursor-pointer"
            >
              Đóng
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div role="tablist" aria-label="Phân mục quản trị" className="flex flex-wrap gap-2 border-b border-[#F5ECE0]/10 pb-4">
          {[
            { id: 'overview' as const, label: 'Tổng quan & Pilot Gate', icon: ShieldCheck },
            { id: 'analytics' as const, label: 'Analytics & Đánh giá', icon: BarChart3 },
            { id: 'candidates' as const, label: 'Candidate DB & Import', icon: Database },
            { id: 'locations' as const, label: 'Vị trí & Bản đồ (127)', icon: MapPin },
            { id: 'vendors' as const, label: 'Xác minh, Vị trí & Công bố', icon: Store },
            { id: 'reports' as const, label: 'Kiểm duyệt Báo cáo', icon: ClipboardCheck },
            { id: 'audit' as const, label: 'Nhật ký Kiểm toán', icon: ScrollText },
            { id: 'users' as const, label: 'Nhân sự & RBAC', icon: Users },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                data-testid={`admin-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#F5ECE0] text-[#0D0B09]'
                    : 'bg-[#161310] border border-[#F5ECE0]/12 text-[#C8BBA8] hover:border-[#D89C42] hover:text-[#F5ECE0]'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* ================================================================= */}
        {/* TAB 2.5 (V4.0 D38): LOCATION ENRICHMENT & 127 COVERAGE WORKSPACE */}
        {/* ================================================================= */}
        {activeTab === 'locations' && (
          <AdminLocationWorkspace
            token={token}
            userRole={user.role}
            onNotify={notify}
          />
        )}

        {/* ================================================================= */}
        {/* TAB 1: OVERVIEW & PILOT GATE */}
        {/* ================================================================= */}
        {activeTab === 'overview' && overview && (
          <div className="space-y-6" data-testid="admin-overview-panel">
            {/* Internal Preview Mode Controller (3 Independent Modes) */}
            <section
              aria-label="Chuyển đổi Chế độ Trải nghiệm Website"
              data-testid="internal-preview-control-card"
              className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${
                isInternalPreview
                  ? 'bg-[#21180C] border-[#D89C42]/65'
                  : 'bg-[#161310] border-[#F5ECE0]/15'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded bg-[#D89C42]/20 border border-[#D89C42]/50 text-[11px] font-bold uppercase tracking-[0.12em] text-[#D89C42]">
                      Server-Verified Mode Switch
                    </span>
                    <span
                      data-testid="active-experience-mode-badge"
                      className={`px-2.5 py-0.5 rounded text-[11px] font-bold uppercase tracking-[0.08em] ${
                        isInternalPreview
                          ? 'bg-[#D89C42] text-[#0D0B09]'
                          : 'bg-[#26201A] text-[#E6DDD0]'
                      }`}
                    >
                      {isInternalPreview
                        ? `Đang bật: Internal Preview (${previewCandidates.length} hồ sơ)`
                        : `Đang bật: Public Demo (${previewStatus?.publicDemoCount ?? 18} mẫu)`}
                    </span>
                  </div>
                  <h2 className="text-[18px] sm:text-[20px] font-bold text-[#F5ECE0]">
                    Chế độ xem nội bộ bằng 127 hồ sơ Candidate Database
                  </h2>
                  <p className="text-[13px] text-[#C8BBA8] leading-[1.6] max-w-3xl">
                    Cho phép Product Owner và thành viên team trải nghiệm toàn bộ website (Trang chủ, Food Session, Smart Filtering, Fair Discovery, Surprise Me, Khám phá &amp; Hồ sơ quán) bằng 127 quán thực tế team GÓP GÓC thu thập mà không làm lộ ra khách ẩn danh và không mở Real Pilot.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={switchingMode}
                    data-testid="toggle-internal-preview-btn"
                    onClick={() => void handleToggleInternalPreview(!isInternalPreview)}
                    className={`px-5 py-2.5 min-h-[44px] rounded-full text-[13.5px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                      isInternalPreview
                        ? 'bg-[#0D0B09] border border-[#D89C42] text-[#F5ECE0] hover:bg-[#D89C42] hover:text-[#0D0B09]'
                        : 'bg-[#D89C42] text-[#0D0B09] hover:bg-[#F5ECE0]'
                    }`}
                  >
                    {switchingMode
                      ? 'Đang xác thực máy chủ...'
                      : isInternalPreview
                      ? 'Tắt Internal Preview → Về Public Demo (18 mẫu)'
                      : `Bật Internal Preview (${overview.counts.candidatesTotal} quán)`}
                  </button>
                </div>
              </div>

              {/* 3 Independent Modes Matrix */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[12.5px]">
                <div
                  className={`rounded-xl p-4 border space-y-1 ${
                    !isInternalPreview
                      ? 'bg-[#1D1813] border-[#D89C42]/55'
                      : 'bg-[#0D0B09]/70 border-[#F5ECE0]/10'
                  }`}
                >
                  <p className="font-bold text-[#F5ECE0]">1. Public Demo Mode</p>
                  <p className="text-[#D89C42] font-semibold">18 địa điểm mô phỏng</p>
                  <p className="text-[#9E9180] leading-[1.5]">
                    Mặc định công khai cho khách ẩn danh. Không chứa bất kỳ hồ sơ thật nào từ Candidate Database.
                  </p>
                </div>

                <div
                  className={`rounded-xl p-4 border space-y-1 ${
                    isInternalPreview
                      ? 'bg-[#2B1F0D] border-[#D89C42]'
                      : 'bg-[#0D0B09]/70 border-[#F5ECE0]/10'
                  }`}
                >
                  <p className="font-bold text-[#F5ECE0]">2. Internal Preview Mode</p>
                  <p className="text-[#D89C42] font-semibold">
                    {overview.counts.candidatesTotal} hồ sơ ứng viên (Chưa xác minh)
                  </p>
                  <p className="text-[#9E9180] leading-[1.5]">
                    Chỉ kích hoạt khi có phiên quản trị xác thực trên máy chủ. 0 GPS giả, D14 vẫn khóa, exposure tách biệt hoàn toàn.
                  </p>
                </div>

                <div className="rounded-xl p-4 border bg-[#0D0B09]/70 border-[#F5ECE0]/10 space-y-1">
                  <p className="font-bold text-[#F5ECE0]">3. Real Pilot Mode</p>
                  <p className="text-[#F29C9C] font-semibold">
                    Đang khóa (ENABLE_REAL_PILOT=false)
                  </p>
                  <p className="text-[#9E9180] leading-[1.5]">
                    Chỉ mở khi hồ sơ hoàn tất khảo sát thực địa, có đồng thuận công bố và qua đủ 8 bước Publication Gate.
                  </p>
                </div>
              </div>

              {isInternalPreview && (
                <div className="pt-3 border-t border-[#D89C42]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-[12.5px] font-medium text-[#E6DDD0]">
                    Thông báo đang hiển thị toàn trang: <strong className="text-[#D89C42]">“{bannerText}”</strong>
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to="/"
                      data-testid="launch-preview-home"
                      className="px-3.5 py-2 rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[12px] font-bold hover:bg-[#D89C42] transition-colors"
                    >
                      Mở Trang chủ ({previewCandidates.length} quán)
                    </Link>
                    <Link
                      to="/food-session"
                      data-testid="launch-preview-food-session"
                      className="px-3.5 py-2 rounded-full border border-[#D89C42]/60 text-[#F5ECE0] text-[12px] font-semibold hover:bg-[#D89C42] hover:text-[#0D0B09] transition-colors"
                    >
                      Mở Food Session
                    </Link>
                    <Link
                      to="/explore"
                      data-testid="launch-preview-explore"
                      className="px-3.5 py-2 rounded-full border border-[#D89C42]/60 text-[#F5ECE0] text-[12px] font-semibold hover:bg-[#D89C42] hover:text-[#0D0B09] transition-colors"
                    >
                      Mở Khám phá &amp; Bản đồ
                    </Link>
                    <Link
                      to="/surprise"
                      data-testid="launch-preview-surprise"
                      className="px-3.5 py-2 rounded-full border border-[#D89C42]/60 text-[#F5ECE0] text-[12px] font-semibold hover:bg-[#D89C42] hover:text-[#0D0B09] transition-colors"
                    >
                      Mở Surprise Me
                    </Link>
                  </div>
                </div>
              )}
            </section>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Candidate DB (Nội bộ)', value: overview.counts.candidatesTotal, note: `${overview.counts.candidatesDuplicateReview} nghi trùng` },
                { label: 'Hồ sơ đang xác minh', value: overview.counts.vendorsTotal, note: `${overview.counts.vendorsVerified} đã xác minh` },
                { label: 'Published DB (Thật)', value: overview.counts.vendorsPublished, note: `${overview.counts.verifiedLocations} điểm verified_point` },
                { label: 'Báo cáo chờ duyệt', value: overview.counts.pendingReports, note: `${overview.counts.criticalReports} khẩn cấp P0` },
              ].map((card) => (
                <article key={card.label} className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-5 space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9E9180]">{card.label}</p>
                  <p className="text-[28px] font-bold text-[#D89C42] tabular-nums">{card.value}</p>
                  <p className="text-[12px] text-[#B4A796]">{card.note}</p>
                </article>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Backend & Supabase Connection Status */}
              <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-6 space-y-3">
                <h2 className="text-[16px] font-bold text-[#F5ECE0] flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#D89C42]" aria-hidden="true" />
                  <span>Trạng thái Kết nối Cơ sở dữ liệu &amp; Supabase</span>
                </h2>
                <div className="grid grid-cols-2 gap-2.5 text-[13px]">
                  <div className="p-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/10">
                    <span className="text-[#9E9180] block text-[11px]">APP_DATA_MODE</span>
                    <strong className="text-[#D89C42] font-mono">{overview.runtime.dataMode}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/10">
                    <span className="text-[#9E9180] block text-[11px]">ENABLE_REAL_PILOT</span>
                    <strong className="text-[#F5ECE0] font-mono">{String(overview.runtime.enableRealPilot)}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/10">
                    <span className="text-[#9E9180] block text-[11px]">Backend Driver</span>
                    <strong className="text-[#F5ECE0] font-mono text-[12px]">{overview.runtime.backendDriver}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/10">
                    <span className="text-[#9E9180] block text-[11px]">Supabase Live</span>
                    <strong className={overview.runtime.supabaseConnected ? 'text-[#9AE6B4]' : 'text-[#F29C9C]'}>
                      {overview.runtime.supabaseConnected ? 'Đã kết nối' : 'REMOTE SUPABASE NOT CONFIGURED'}
                    </strong>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/10 col-span-2">
                    <span className="text-[#9E9180] block text-[11px]">Health State · Migration Status</span>
                    <strong className="text-[#D89C42] font-mono text-[12px]">
                      {overview.runtime.healthState ?? 'state_a_local_sqlite_staging'} ·{' '}
                      {overview.runtime.migrationStatus ?? 'local_sqlite_active'}
                    </strong>
                  </div>
                </div>
                <p className="text-[12.5px] text-[#C8BBA8] leading-[1.6]">{overview.runtime.supabaseDetail}</p>
              </div>

              {/* Pilot Readiness Gate Checklist */}
              <div className="bg-[#161310] border border-[#D89C42]/35 rounded-2xl p-6 space-y-3">
                <h2 className="text-[16px] font-bold text-[#F5ECE0] flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#D89C42]" aria-hidden="true" />
                  <span>Cổng kích hoạt Real Pilot ({overview.pilotReadiness.status})</span>
                </h2>
                <ul className="space-y-2 text-[13px] text-[#E6DDD0]">
                  {overview.pilotReadiness.blockers.map((blocker) => (
                    <li key={blocker} className="flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 text-[#F29C9C] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{blocker}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-[12px] text-[#9E9180] pt-2 border-t border-[#F5ECE0]/10">
                  {overview.phase6AnalyticsStatus}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: CANDIDATE DATABASE & IDEMPOTENT IMPORT PIPELINE */}
        {/* ================================================================= */}
        {activeTab === 'candidates' && (
          <div className="space-y-5" data-testid="admin-candidates-panel">
            <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="text-[17px] font-bold text-[#F5ECE0]">
                    Kho hồ sơ Ứng viên Nội bộ ({candidatesTotal} bản ghi)
                  </h2>
                  <p className="text-[12.5px] text-[#9E9180]">
                    Đã cô lập hoàn toàn khỏi frontend bundle &amp; API công khai. Tuyệt đối không công bố trực tiếp từ bước import.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="admin-import-dryrun-btn"
                    onClick={() => void handleRunImport('dry-run')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-full border border-[#D89C42]/50 text-[#D89C42] text-[12.5px] font-semibold hover:bg-[#D89C42]/15 cursor-pointer"
                  >
                    <FileSearch className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Import Dry-Run</span>
                  </button>
                  <button
                    type="button"
                    data-testid="admin-import-execute-btn"
                    onClick={() => void handleRunImport('execute')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[12.5px] font-semibold hover:bg-[#D89C42] cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Chạy Import Idempotent</span>
                  </button>
                </div>
              </div>

              {importSummary && (
                <div
                  data-testid="admin-import-result"
                  className="p-3.5 rounded-xl bg-[#0D0B09] border border-[#D89C42]/40 text-[12.5px] text-[#E6DDD0] font-mono"
                >
                  {importSummary}
                </div>
              )}

              {/* Filters */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="search"
                  value={candSearch}
                  onChange={(e) => {
                    setCandSearch(e.target.value);
                    setCandPage(1);
                  }}
                  placeholder="Tìm tên quán, địa chỉ, món (có/không dấu)..."
                  aria-label="Tìm ứng viên"
                  className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0] placeholder:text-[#7E7366]"
                />
                <select
                  aria-label="Lọc danh mục ứng viên"
                  value={candCategory}
                  onChange={(e) => {
                    setCandCategory(e.target.value);
                    setCandPage(1);
                  }}
                  className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
                >
                  <option value="all">Tất cả danh mục</option>
                  {CATEGORY_TREE.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
                <select
                  aria-label="Lọc khu vực ứng viên"
                  value={candZone}
                  onChange={(e) => {
                    setCandZone(e.target.value);
                    setCandPage(1);
                  }}
                  className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
                >
                  <option value="all">Tất cả khu vực</option>
                  {BINH_THANH_MAP_ZONES.map((z) => (
                    <option key={z.id} value={z.id}>{z.label}</option>
                  ))}
                </select>
                <select
                  aria-label="Lọc trạng thái ứng viên"
                  value={candStatus}
                  onChange={(e) => {
                    setCandStatus(e.target.value);
                    setCandPage(1);
                  }}
                  className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="candidate">candidate (Chưa khảo sát)</option>
                  <option value="duplicate_review">duplicate_review (Nghi trùng)</option>
                  <option value="survey_queued">survey_queued (Hàng đợi khảo sát)</option>
                  <option value="promoted">promoted (Đã sang xác minh)</option>
                  <option value="rejected">rejected (Từ chối)</option>
                </select>
              </div>
            </div>

            {/* Candidate Table */}
            <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="bg-[#110E0B] text-[#9E9180] text-[11px] uppercase tracking-[0.12em]">
                  <tr>
                    <th className="py-3 px-4">Mã / Tên ứng viên</th>
                    <th className="py-3 px-4">Địa chỉ &amp; Phân loại đường</th>
                    <th className="py-3 px-4">Giá nguồn</th>
                    <th className="py-3 px-4">Trạng thái</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F5ECE0]/10">
                  {candidates.map((c) => (
                    <tr key={c.id} className="hover:bg-[#1D1813]/60">
                      <td className="py-3 px-4 align-top">
                        <p className="font-semibold text-[#F5ECE0]">{c.normalizedName}</p>
                        <p className="text-[11px] text-[#9E9180] font-mono">
                          {c.sourceExternalId} · {c.primaryCategoryId}
                        </p>
                        {c.possibleDuplicateOf && (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded bg-[#9B2929]/25 text-[#FFB4B4] text-[10.5px]">
                            Nghi trùng với {c.possibleDuplicateOf} (không tự gộp)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 align-top max-w-xs">
                        <p className="text-[#E6DDD0]">{c.rawAddress}</p>
                        {c.renamedStreetAliases.length > 0 && (
                          <p className="text-[11px] text-[#D89C42] mt-0.5">
                            Đường đổi tên: {c.renamedStreetAliases.join(', ')}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 align-top tabular-nums text-[#E6DDD0]">
                        {c.rawPriceText || 'Thiếu'}
                      </td>
                      <td className="py-3 px-4 align-top">
                        <span className="px-2 py-0.5 rounded bg-[#0D0B09] border border-[#F5ECE0]/15 text-[11px] font-mono text-[#D89C42]">
                          {c.candidateStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 align-top text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setInspectCandidate(c)}
                          className="px-2.5 py-1 rounded-lg border border-[#F5ECE0]/15 text-[11.5px] text-[#C8BBA8] hover:border-[#D89C42] cursor-pointer"
                        >
                          Dữ liệu gốc
                        </button>
                        {!c.promotedVendorId && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleCandidateStatus(c.id, 'survey_queued')}
                              className="px-2.5 py-1 rounded-lg border border-[#F5ECE0]/15 text-[11.5px] text-[#E6DDD0] hover:border-[#D89C42] cursor-pointer"
                            >
                              Xếp khảo sát
                            </button>
                            <button
                              type="button"
                              data-testid={`promote-candidate-${c.sourceExternalId}`}
                              onClick={() => void handlePromoteCandidate(c)}
                              className="px-2.5 py-1 rounded-lg bg-[#D89C42] text-[#0D0B09] text-[11.5px] font-semibold hover:bg-[#F5ECE0] cursor-pointer"
                            >
                              Chuyển xác minh
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Pagination bar so Admins can browse & manage ALL 127 candidates */}
              <div
                data-testid="admin-candidates-pagination"
                className="px-4 py-3 border-t border-[#F5ECE0]/10 bg-[#110E0B] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[12.5px] text-[#C8BBA8]"
              >
                <p className="tabular-nums">
                  {candidatesTotal === 0
                    ? 'Không có hồ sơ ứng viên khớp bộ lọc.'
                    : `Đang hiển thị ${(candPage - 1) * candLimit + 1}–${Math.min(
                        candPage * candLimit,
                        candidatesTotal
                      )} / ${candidatesTotal} hồ sơ ứng viên (Trang ${candPage} / ${Math.max(
                        1,
                        Math.ceil(candidatesTotal / candLimit)
                      )})`}
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Số hồ sơ ứng viên mỗi trang"
                    value={candLimit}
                    onChange={(e) => {
                      setCandLimit(Number(e.target.value));
                      setCandPage(1);
                    }}
                    className="min-h-[34px] rounded-lg border border-[#F5ECE0]/15 bg-[#0D0B09] px-2.5 text-[12px] text-[#F5ECE0]"
                  >
                    <option value={25}>25 / trang</option>
                    <option value={50}>50 / trang</option>
                    <option value={150}>Tất cả (tối đa 150)</option>
                  </select>
                  <button
                    type="button"
                    data-testid="admin-cand-prev-page"
                    disabled={candPage <= 1}
                    onClick={() => setCandPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-lg border border-[#F5ECE0]/15 text-[12px] text-[#E6DDD0] hover:border-[#D89C42] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    Trang trước
                  </button>
                  <button
                    type="button"
                    data-testid="admin-cand-next-page"
                    disabled={candPage * candLimit >= candidatesTotal}
                    onClick={() => setCandPage((p) => p + 1)}
                    className="px-3 py-1.5 rounded-lg border border-[#F5ECE0]/15 text-[12px] text-[#E6DDD0] hover:border-[#D89C42] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    Trang sau
                  </button>
                </div>
              </div>
            </div>

            {inspectCandidate && (
              <div className="bg-[#110E0B] border border-[#D89C42]/50 rounded-2xl p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-[14px] font-bold text-[#D89C42]">
                    Dữ liệu nguồn gốc (Read-Only): {inspectCandidate.normalizedName}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setInspectCandidate(null)}
                    className="text-[12px] text-[#C8BBA8] underline cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
                <pre className="text-[11.5px] font-mono text-[#C8BBA8] overflow-x-auto bg-[#0D0B09] p-3.5 rounded-xl">
                  {JSON.stringify(inspectCandidate.rawPayload, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: VENDOR VERIFICATION, LOCATIONS & BACKEND PUBLICATION GATE */}
        {/* ================================================================= */}
        {activeTab === 'vendors' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" data-testid="admin-vendors-panel">
            <div className="lg:col-span-4 bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-4 space-y-3">
              <h2 className="text-[15px] font-bold text-[#F5ECE0]">
                Hồ sơ trong quy trình xác minh ({vendors.length})
              </h2>
              {vendors.length === 0 ? (
                <p className="text-[13px] text-[#9E9180] leading-[1.6]">
                  Chưa có hồ sơ nào được chuyển từ kho Ứng viên. Vào tab <strong>Candidate DB &amp; Import</strong> và bấm <strong>Chuyển xác minh</strong> để bắt đầu.
                </p>
              ) : (
                <ul className="space-y-2">
                  {vendors.map((v) => (
                    <li key={v.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedVendorId(v.id)}
                        className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                          selectedVendor?.id === v.id
                            ? 'bg-[#1F1A14] border-[#D89C42]'
                            : 'bg-[#0D0B09] border-[#F5ECE0]/10 hover:border-[#F5ECE0]/30'
                        }`}
                      >
                        <p className="font-semibold text-[13.5px] text-[#F5ECE0]">{v.name}</p>
                        <div className="flex items-center justify-between mt-1 text-[11px]">
                          <span className="font-mono text-[#D89C42]">{v.status}</span>
                          <span className={v.publicationGate.eligible ? 'text-[#9AE6B4]' : 'text-[#9E9180]'}>
                            {v.publicationGate.eligible
                              ? 'Đạt Publication Gate'
                              : `Thiếu ${v.publicationGate.failedChecks.length} điều kiện`}
                          </span>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="lg:col-span-8 space-y-5">
              {selectedVendor ? (
                <>
                  {/* Publication Gate Card */}
                  <div className="bg-[#161310] border border-[#D89C42]/40 rounded-2xl p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-mono uppercase text-[#D89C42]">
                          {selectedVendor.slug} · Trạng thái: {selectedVendor.status}
                        </p>
                        <h3 className="text-[20px] font-bold text-[#F5ECE0]">{selectedVendor.name}</h3>
                      </div>
                      <button
                        type="button"
                        data-testid="admin-publish-toggle-btn"
                        onClick={() => void handlePublishToggle(selectedVendor)}
                        className={`px-4 py-2 min-h-[42px] rounded-full text-[13px] font-semibold cursor-pointer ${
                          selectedVendor.status === 'published'
                            ? 'bg-[#9B2929] text-[#FFF8EE]'
                            : 'bg-[#F5ECE0] text-[#0D0B09] hover:bg-[#D89C42]'
                        }`}
                      >
                        {selectedVendor.status === 'published'
                          ? 'Gỡ công bố (Unpublish)'
                          : 'Thử Công bố (Backend Gate)'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12.5px]">
                      {Object.entries(selectedVendor.publicationGate.details).map(([key, passed]) => (
                        <div
                          key={key}
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg border ${
                            passed
                              ? 'bg-[#17281F]/60 border-[#48BB78]/35 text-[#C6F6D5]'
                              : 'bg-[#0D0B09] border-[#F5ECE0]/10 text-[#9E9180]'
                          }`}
                        >
                          {passed ? (
                            <CheckCircle2 className="w-4 h-4 text-[#48BB78] shrink-0" aria-hidden="true" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-[#D89C42] shrink-0" aria-hidden="true" />
                          )}
                          <span>{GATE_CHECK_LABELS[key] ?? key}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Location Management Form */}
                  <form onSubmit={handleAddLocation} className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-5 space-y-3">
                    <h4 className="text-[15px] font-bold text-[#F5ECE0] flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#D89C42]" aria-hidden="true" />
                      <span>Quản lý Điểm bán &amp; Tọa độ (Hiện có {selectedVendor.locations.length} điểm)</span>
                    </h4>
                    <div className="space-y-1.5 text-[12px] text-[#C8BBA8]">
                      {selectedVendor.locations.map((loc) => (
                        <div key={loc.id} className="p-2.5 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/10">
                          <strong>{loc.location_label}</strong> — {loc.address_text} ·{' '}
                          <span className="font-mono text-[#D89C42]">{loc.precision_level}</span> ·{' '}
                          {loc.lat !== null && loc.lng !== null ? `(${loc.lat}, ${loc.lng})` : 'Chưa có GPS'} ·{' '}
                          {loc.is_public_approved ? 'Đã duyệt công bố' : 'Chưa duyệt'}
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                      <input
                        required
                        value={locLabel}
                        onChange={(e) => setLocLabel(e.target.value)}
                        placeholder="Nhãn điểm bán (VD: Quán chính / Xe buổi sáng)"
                        className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
                      />
                      <input
                        required
                        value={locAddress}
                        onChange={(e) => setLocAddress(e.target.value)}
                        placeholder="Địa chỉ thực tế"
                        className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
                      />
                      <input
                        value={locLandmark}
                        onChange={(e) => setLocLandmark(e.target.value)}
                        placeholder="Mốc nhận diện (VD: Đối diện cổng FTU CSII)"
                        className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
                      />
                      <select
                        value={locPrecision}
                        onChange={(e) => setLocPrecision(e.target.value)}
                        className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
                      >
                        <option value="unverified_missing">unverified_missing</option>
                        <option value="estimated_address">estimated_address</option>
                        <option value="alley_address">alley_address</option>
                        <option value="expected_area">expected_area</option>
                        <option value="verified_point">verified_point (Yêu cầu tọa độ &amp; bằng chứng)</option>
                      </select>
                      <input
                        value={locLat}
                        onChange={(e) => setLocLat(e.target.value)}
                        placeholder="Latitude WGS84 (VD: 10.806120)"
                        className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
                      />
                      <input
                        value={locLng}
                        onChange={(e) => setLocLng(e.target.value)}
                        placeholder="Longitude WGS84 (VD: 106.713020)"
                        className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
                      />
                      <input
                        value={locSource}
                        onChange={(e) => setLocSource(e.target.value)}
                        placeholder="Nguồn bằng chứng khảo sát (bắt buộc nếu verified_point)"
                        className="sm:col-span-2 min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-[12.5px] text-[#C8BBA8]">
                      <input
                        type="checkbox"
                        checked={locApproved}
                        onChange={(e) => setLocApproved(e.target.checked)}
                        className="accent-[#D89C42]"
                      />
                      <span>Đánh dấu điểm bán này đủ chuẩn duyệt công bố</span>
                    </label>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={capturingGps}
                        data-testid="field-capture-gps-btn"
                        onClick={handleCaptureDeviceGps}
                        className="px-4 py-2 min-h-[40px] rounded-full border border-[#D89C42]/60 text-[#D89C42] text-[12.5px] font-semibold hover:bg-[#D89C42]/15 cursor-pointer disabled:opacity-50"
                      >
                        {capturingGps ? 'Đang đọc GPS thiết bị...' : 'Lấy tọa độ thiết bị tại điểm khảo sát'}
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 min-h-[40px] rounded-full bg-[#D89C42] text-[#0D0B09] text-[12.5px] font-semibold hover:bg-[#F5ECE0] cursor-pointer"
                      >
                        Lưu điểm bán (Kiểm tra chống tọa độ 0,0)
                      </button>
                    </div>
                  </form>

                  {/* Consent & Field Verification Forms */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <form onSubmit={handleRecordConsent} className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-5 space-y-3">
                      <h4 className="text-[14px] font-bold text-[#F5ECE0]">
                        Ghi nhận Đồng thuận công bố ({selectedVendor.consents.length})
                      </h4>
                      <input
                        required
                        minLength={4}
                        value={consentEvidence}
                        onChange={(e) => setConsentEvidence(e.target.value)}
                        placeholder="Mã phiếu đồng thuận (VD: CONSENT-FTU-2026-01)"
                        className="w-full min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-full border border-[#D89C42]/50 text-[#D89C42] text-[12.5px] font-semibold hover:bg-[#D89C42]/15 cursor-pointer"
                      >
                        Lưu đồng thuận (90 ngày)
                      </button>
                    </form>

                    <form onSubmit={handleVerifyVendor} className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-5 space-y-3">
                      <h4 className="text-[14px] font-bold text-[#F5ECE0]">
                        Ghi biên bản Xác minh thực địa ({selectedVendor.verifications.length})
                      </h4>
                      <input
                        required
                        minLength={5}
                        value={verifySource}
                        onChange={(e) => setVerifySource(e.target.value)}
                        placeholder="Nguồn xác minh (VD: Khảo sát trực tiếp 28/11 tại D5)"
                        className="w-full min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
                      />
                      <input
                        value={verifyNote}
                        onChange={(e) => setVerifyNote(e.target.value)}
                        placeholder="Ghi chú kiểm chứng giá/món"
                        className="w-full min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[12.5px] font-semibold hover:bg-[#D89C42] cursor-pointer"
                      >
                        Xác nhận Verified (Hạn 7 ngày)
                      </button>
                    </form>
                  </div>

                  {/* Field Verification Workspace: Menu, Schedule & Evidence Media */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <form
                      onSubmit={handleAddMenuItem}
                      data-testid="field-menu-form"
                      className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-5 space-y-3"
                    >
                      <h4 className="text-[14px] font-bold text-[#F5ECE0]">
                        Thực đơn &amp; Giá khảo sát ({selectedVendor.menus.length} món)
                      </h4>
                      <ul className="text-[12px] text-[#C8BBA8] space-y-1 max-h-28 overflow-y-auto">
                        {selectedVendor.menus.map((m) => (
                          <li key={m.id}>
                            • {m.name}: {formatVnd(m.price_min_vnd)} – {formatVnd(m.price_max_vnd)} / {m.price_unit_label}
                          </li>
                        ))}
                      </ul>
                      <input
                        required
                        minLength={2}
                        value={menuName}
                        onChange={(e) => setMenuName(e.target.value)}
                        placeholder="Tên món thực tế (VD: Cơm sườn bì chả)"
                        className="w-full min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="number"
                          min={0}
                          required
                          value={menuMinPrice}
                          onChange={(e) => setMenuMinPrice(e.target.value)}
                          placeholder="Giá min"
                          className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-2.5 text-[12.5px] text-[#F5ECE0]"
                        />
                        <input
                          type="number"
                          min={0}
                          required
                          value={menuMaxPrice}
                          onChange={(e) => setMenuMaxPrice(e.target.value)}
                          placeholder="Giá max"
                          className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-2.5 text-[12.5px] text-[#F5ECE0]"
                        />
                        <input
                          required
                          value={menuUnit}
                          onChange={(e) => setMenuUnit(e.target.value)}
                          placeholder="Đơn vị (phần/tô/nồi)"
                          className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-2.5 text-[12.5px] text-[#F5ECE0]"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2 min-h-[40px] rounded-full border border-[#D89C42]/50 text-[#D89C42] text-[12.5px] font-semibold hover:bg-[#D89C42]/15 cursor-pointer"
                      >
                        Thêm món khảo sát
                      </button>
                    </form>

                    <form
                      onSubmit={handleAddSchedule}
                      data-testid="field-schedule-form"
                      className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-5 space-y-3"
                    >
                      <h4 className="text-[14px] font-bold text-[#F5ECE0]">
                        Lịch bán theo điểm bán ({selectedVendor.schedules?.length ?? 0} khung)
                      </h4>
                      <ul className="text-[12px] text-[#C8BBA8] space-y-1 max-h-28 overflow-y-auto">
                        {(selectedVendor.schedules ?? []).map((sc) => (
                          <li key={sc.id}>
                            • Thứ {sc.weekday_iso === 7 ? 'CN' : sc.weekday_iso + 1}: {sc.start_local}–{sc.end_local} ({sc.slot_label})
                          </li>
                        ))}
                      </ul>
                      <select
                        value={schedLocationId || selectedVendor.locations[0]?.id || ''}
                        onChange={(e) => setSchedLocationId(e.target.value)}
                        className="w-full min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[12.5px] text-[#F5ECE0]"
                      >
                        {selectedVendor.locations.map((loc) => (
                          <option key={loc.id} value={loc.id}>
                            {loc.location_label}
                          </option>
                        ))}
                      </select>
                      <div className="grid grid-cols-3 gap-2">
                        <select
                          value={schedWeekday}
                          onChange={(e) => setSchedWeekday(e.target.value)}
                          className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-2 text-[12.5px] text-[#F5ECE0]"
                        >
                          <option value="1">Thứ 2</option>
                          <option value="2">Thứ 3</option>
                          <option value="3">Thứ 4</option>
                          <option value="4">Thứ 5</option>
                          <option value="5">Thứ 6</option>
                          <option value="6">Thứ 7</option>
                          <option value="7">Chủ nhật</option>
                        </select>
                        <input
                          value={schedStart}
                          onChange={(e) => setSchedStart(e.target.value)}
                          placeholder="07:00"
                          className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-2.5 text-[12.5px] text-[#F5ECE0]"
                        />
                        <input
                          value={schedEnd}
                          onChange={(e) => setSchedEnd(e.target.value)}
                          placeholder="21:00"
                          className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-2.5 text-[12.5px] text-[#F5ECE0]"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={schedSlot}
                          onChange={(e) =>
                            setSchedSlot(
                              e.target.value as 'all' | 'morning' | 'lunch' | 'afternoon' | 'evening'
                            )
                          }
                          className="min-h-[38px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-2.5 text-[12.5px] text-[#F5ECE0]"
                        >
                          <option value="all">Cả ngày</option>
                          <option value="morning">Buổi sáng</option>
                          <option value="lunch">Buổi trưa</option>
                          <option value="afternoon">Buổi chiều</option>
                          <option value="evening">Buổi tối</option>
                        </select>
                        <button
                          type="submit"
                          className="px-4 py-2 min-h-[38px] rounded-full border border-[#D89C42]/50 text-[#D89C42] text-[12.5px] font-semibold hover:bg-[#D89C42]/15 cursor-pointer"
                        >
                          Lưu khung giờ
                        </button>
                      </div>
                    </form>
                  </div>

                  {/* Survey Photo & Evidence Media Metadata */}
                  <form
                    onSubmit={handleAddMedia}
                    data-testid="field-media-form"
                    className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-5 space-y-3"
                  >
                    <h4 className="text-[14px] font-bold text-[#F5ECE0]">
                      Ảnh khảo sát &amp; Bằng chứng lưu trữ ({selectedVendor.media?.length ?? 0} tệp)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <select
                        value={mediaVisibility}
                        onChange={(e) =>
                          setMediaVisibility(
                            e.target.value as
                              | 'internal_survey'
                              | 'verification_evidence'
                              | 'consent_document'
                              | 'public_approved'
                          )
                        }
                        className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[12.5px] text-[#F5ECE0]"
                      >
                        <option value="internal_survey">internal_survey (Private)</option>
                        <option value="verification_evidence">verification_evidence (Private)</option>
                        <option value="consent_document">consent_document (Private)</option>
                        <option value="public_approved">public_approved (Public — cần duyệt quyền)</option>
                      </select>
                      <input
                        required
                        minLength={5}
                        value={mediaPath}
                        onChange={(e) => setMediaPath(e.target.value)}
                        placeholder="Đường dẫn bucket (VD: vendor-internal-evidence/v01-front.jpg)"
                        className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[12.5px] text-[#F5ECE0]"
                      />
                      <input
                        required
                        minLength={4}
                        value={mediaRightsSource}
                        onChange={(e) => setMediaRightsSource(e.target.value)}
                        placeholder="Nguồn bản quyền (VD: Team GÓP GÓC tự chụp 29/11)"
                        className="min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[12.5px] text-[#F5ECE0]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="flex items-center gap-2 text-[12.5px] text-[#C8BBA8]">
                        <input
                          type="checkbox"
                          checked={mediaRightsVerified}
                          onChange={(e) => setMediaRightsVerified(e.target.checked)}
                          className="accent-[#D89C42]"
                        />
                        <span>Đã xác minh quyền sử dụng hình ảnh hợp lệ</span>
                      </label>
                      <button
                        type="submit"
                        className="px-4 py-2 min-h-[38px] rounded-full border border-[#D89C42]/50 text-[#D89C42] text-[12.5px] font-semibold hover:bg-[#D89C42]/15 cursor-pointer"
                      >
                        Ghi nhận ảnh / chứng cứ
                      </button>
                    </div>
                  </form>
                </>
              ) : (
                <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-8 text-center text-[13.5px] text-[#9E9180]">
                  Chọn một hồ sơ bên trái hoặc chuyển ứng viên sang quy trình xác minh.
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 4: COMMUNITY REPORT MODERATION QUEUE */}
        {/* ================================================================= */}
        {activeTab === 'reports' && (
          <div className="space-y-4" data-testid="admin-reports-panel">
            <h2 className="text-[17px] font-bold text-[#F5ECE0]">
              Hàng đợi Kiểm duyệt Báo cáo Cộng đồng ({reports.length})
            </h2>
            {reports.length === 0 ? (
              <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-6 text-[13.5px] text-[#9E9180]">
                Chưa có báo cáo cộng đồng nào được gửi lên máy chủ. Khi người dùng gửi báo cáo từ trang Khám phá hoặc Hồ sơ quán, báo cáo sẽ xuất hiện tại đây ở trạng thái <code>pending_review</code>.
              </div>
            ) : (
              <div className="space-y-3">
                {reports.map((rp) => (
                  <article key={rp.id} className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-[#0D0B09] border border-[#D89C42]/40 text-[#D89C42] mr-2">
                          {rp.category}
                        </span>
                        <span
                          className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded ${
                            rp.severity === 'critical_p0'
                              ? 'bg-[#9B2929] text-[#FFF8EE]'
                              : 'bg-[#1D1813] text-[#E6DDD0]'
                          }`}
                        >
                          {rp.severity}
                        </span>
                        <h3 className="text-[16px] font-bold text-[#F5ECE0] mt-1">
                          {rp.vendor_name_snapshot}{' '}
                          <span className="text-[12px] font-normal text-[#9E9180]">({rp.vendor_slug_snapshot})</span>
                        </h3>
                      </div>
                      <span className="text-[12px] font-mono text-[#D89C42]">{rp.status}</span>
                    </div>

                    <p className="text-[13.5px] text-[#E6DDD0] leading-[1.6]">{rp.summary}</p>
                    {rp.suggested_location_note && (
                      <p className="text-[12.5px] text-[#D89C42]">
                        Gợi ý vị trí mới (chưa kiểm chứng): {rp.suggested_location_note}
                      </p>
                    )}

                    <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#F5ECE0]/10">
                      <input
                        value={modReasonById[rp.id] ?? ''}
                        onChange={(e) =>
                          setModReasonById((prev) => ({ ...prev, [rp.id]: e.target.value }))
                        }
                        placeholder="Lý do kiểm duyệt (bắt buộc >= 4 ký tự)..."
                        className="flex-1 min-h-[38px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleModerateReport(rp.id, 'verified')}
                        className="px-3.5 py-1.5 rounded-xl bg-[#D89C42] text-[#0D0B09] text-[12px] font-semibold cursor-pointer"
                      >
                        Xác nhận đúng
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleModerateReport(rp.id, 'rejected')}
                        className="px-3.5 py-1.5 rounded-xl border border-[#F5ECE0]/20 text-[#C8BBA8] text-[12px] font-semibold cursor-pointer"
                      >
                        Từ chối
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleModerateReport(rp.id, 'resolved')}
                        className="px-3.5 py-1.5 rounded-xl border border-[#48BB78]/40 text-[#9AE6B4] text-[12px] font-semibold cursor-pointer"
                      >
                        Đóng đã xử lý
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 5: APPEND-ONLY AUDIT LOGS */}
        {/* ================================================================= */}
        {activeTab === 'audit' && (
          <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl overflow-x-auto" data-testid="admin-audit-panel">
            <div className="p-5 border-b border-[#F5ECE0]/10">
              <h2 className="text-[17px] font-bold text-[#F5ECE0]">
                Nhật ký Kiểm toán bất biến (Append-Only · {auditLogs.length} bản ghi gần nhất)
              </h2>
              <p className="text-[12.5px] text-[#9E9180]">
                Cơ sở dữ liệu khóa cứng lệnh UPDATE và DELETE đối với bảng audit_logs. Không ghi mật khẩu hay secret.
              </p>
            </div>
            <table className="w-full text-left text-[12.5px]">
              <thead className="bg-[#110E0B] text-[#9E9180] text-[11px] uppercase tracking-[0.12em]">
                <tr>
                  <th className="py-2.5 px-4">Thời điểm (UTC)</th>
                  <th className="py-2.5 px-4">Người thao tác</th>
                  <th className="py-2.5 px-4">Hành động</th>
                  <th className="py-2.5 px-4">Đối tượng</th>
                  <th className="py-2.5 px-4">Kết quả / Lý do</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5ECE0]/10">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 font-mono text-[11.5px] text-[#9E9180] whitespace-nowrap">
                      {log.created_at.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="text-[#F5ECE0]">{log.actor_email}</span>{' '}
                      <span className="text-[11px] font-mono text-[#D89C42]">({log.actor_role})</span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[#E6DDD0]">{log.action}</td>
                    <td className="py-2.5 px-4 font-mono text-[11.5px] text-[#B4A796]">
                      {log.target_type}:{log.target_id.slice(0, 12)}
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          log.outcome === 'success'
                            ? 'bg-[#17281F] text-[#9AE6B4]'
                            : 'bg-[#2C1515] text-[#FFB4B4]'
                        }`}
                      >
                        {log.outcome}
                      </span>
                      {log.reason && <span className="ml-2 text-[#C8BBA8]">{log.reason}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 6: USERS & RBAC */}
        {/* ================================================================= */}
        {activeTab === 'users' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" data-testid="admin-users-panel">
            <form
              onSubmit={handleCreateUser}
              className="lg:col-span-5 bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-5 space-y-3"
            >
              <h2 className="text-[16px] font-bold text-[#F5ECE0]">Tạo tài khoản thành viên GÓP GÓC</h2>
              <input
                type="email"
                required
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                placeholder="thanhvien@gopgoc.vn"
                className="w-full min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
              />
              <input
                required
                minLength={2}
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                placeholder="Họ tên thành viên"
                className="w-full min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
              />
              <input
                type="password"
                required
                minLength={8}
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                placeholder="Mật khẩu tạm (>= 8 ký tự)"
                className="w-full min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
              />
              <select
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value as AdminRole)}
                className="w-full min-h-[40px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] px-3 text-[13px] text-[#F5ECE0]"
              >
                {(Object.keys(ROLE_LABELS) as AdminRole[]).map((r) => (
                  <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                ))}
              </select>
              <button
                type="submit"
                className="w-full min-h-[42px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[13px] font-semibold hover:bg-[#D89C42] cursor-pointer"
              >
                Thêm thành viên quản trị
              </button>
            </form>

            <div className="lg:col-span-7 bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-5 space-y-3">
              <h2 className="text-[16px] font-bold text-[#F5ECE0]">Danh sách nhân sự quản trị ({adminUsers.length})</h2>
              <ul className="space-y-2.5">
                {adminUsers.map((u) => (
                  <li
                    key={u.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/10 text-[13px]"
                  >
                    <div>
                      <p className="font-semibold text-[#F5ECE0]">{u.display_name}</p>
                      <p className="text-[12px] text-[#9E9180]">{u.email}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-[#161310] border border-[#D89C42]/40 text-[#D89C42] font-mono text-[12px]">
                      {u.role}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 7: PHASE 6 PRODUCT ANALYTICS & FAIR DISCOVERY EVALUATION LAB  */}
        {/* ================================================================= */}
        {activeTab === 'analytics' && (
          <Suspense
            fallback={
              <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-10 text-center text-[13px] text-[#9E9180]">
                Đang tải không gian Analytics &amp; Đánh giá Fair Discovery...
              </div>
            }
          >
            <AdminAnalyticsWorkspace
              token={token}
              userRole={user.role}
              onNotify={notify}
            />
          </Suspense>
        )}
      </section>
    </div>
  );
}
