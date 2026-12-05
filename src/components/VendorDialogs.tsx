import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, MessageSquare, PhoneCall, X } from 'lucide-react';
import {
  recordLocalDemoSubmission,
  type LocalDemoReportCategory,
} from '../lib/demo-session-store';
import { submitCommunityReportToBackend } from '../lib/public-catalog-provider';

import { submitVoluntaryFeedback } from '../lib/analytics-client';
import { useInternalPreview } from '../lib/internal-preview-context';

interface BaseDialogProps {
  isOpen: boolean;
  onClose: () => void;
  vendorId: string;
  vendorName: string;
  onSubmitted?: () => void;
}

export function FeedbackDialog({
  isOpen,
  onClose,
  vendorId,
  vendorName,
  onSubmitted,
}: BaseDialogProps) {
  const { isInternalPreview, adminToken } = useInternalPreview();
  const [foundSuitable, setFoundSuitable] = useState<'yes' | 'no' | 'skip'>('yes');
  const [selfReportedVisit, setSelfReportedVisit] = useState<'yes' | 'no' | 'skip'>('skip');
  const [purchased, setPurchased] = useState<'yes' | 'no' | 'skip'>('skip');
  const [openedMaps, setOpenedMaps] = useState<'yes' | 'no' | 'skip'>('skip');
  const [firstDiscovery, setFirstDiscovery] = useState<'yes' | 'no' | 'unknown' | 'skip'>('yes');
  const [infoAccuracy, setInfoAccuracy] = useState<'accurate' | 'minor_diff' | 'inaccurate' | 'skip'>(
    'accurate'
  );
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    recordLocalDemoSubmission({
      kind: 'feedback',
      payload: {
        id: `fb-demo-${Date.now().toString(36)}`,
        vendorId,
        vendorName,
        purchased: purchased === 'yes' ? 'yes' : 'no',
        firstDiscovery: firstDiscovery === 'skip' ? 'unknown' : firstDiscovery,
        infoAccuracy: infoAccuracy === 'skip' ? 'accurate' : infoAccuracy,
        rating,
        comment: comment.trim(),
        submittedAt: new Date().toISOString(),
      },
    });
    void submitVoluntaryFeedback({
      catalogMode: isInternalPreview ? 'internal_preview' : 'public_demo',
      vendorId,
      foundSuitable,
      decisionSeconds: null,
      firstDiscovery,
      infoHelpful: infoAccuracy,
      openedMaps,
      selfReportedVisit,
      selfReportedPurchase: purchased,
      satisfactionScore: rating,
      comment: comment.trim(),
      adminToken: isInternalPreview ? adminToken : null,
    });
    setSubmitted(true);
    onSubmitted?.();
  };

  const handleClose = () => {
    setSubmitted(false);
    setComment('');
    setRating(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#090806]/80 backdrop-blur-xs motion-filter-settle"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-dialog-title"
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#161310] text-[#F5ECE0] border border-[#F5ECE0]/15 rounded-2xl p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#F5ECE0]/10 pb-4">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D89C42]">
              Phản hồi tự nguyện · Riêng tư
            </p>
            <h2
              id="feedback-dialog-title"
              className="font-display-preview text-[24px] font-medium text-[#F5ECE0] leading-tight"
            >
              Gửi phản hồi về {vendorName}
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={handleClose}
            aria-label="Đóng hộp thoại phản hồi"
            className="p-2 min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full border border-[#F5ECE0]/15 text-[#C8BBA8] hover:border-[#D89C42] hover:text-[#D89C42] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {submitted ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#1D1813] border border-[#D89C42]/35 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#D89C42] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1 text-[14px]">
                <p className="font-semibold text-[#F5ECE0]">
                  Đã ghi nhận phản hồi tự nguyện riêng tư
                </p>
                <p className="text-[12px] text-[#B4A796] leading-[1.65]">
                  Cảm ơn bạn đã chia sẻ! Phản hồi được lưu riêng tư phục vụ đánh giá chất lượng thông tin và nghiên cứu trải nghiệm (mức bằng chứng tự báo cáo E3), tuyệt đối không công khai thành bảng xếp hạng sao hay nhận xét tiêu cực về quán.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="w-full px-5 py-2.5 min-h-[44px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#D89C42] transition-colors cursor-pointer"
            >
              Đóng
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <fieldset className="space-y-2">
              <legend className="text-[13px] font-semibold text-[#F5ECE0]">
                1. Bạn có tìm được món phù hợp nhu cầu không?
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { value: 'yes' as const, label: 'Có, phù hợp' },
                  { value: 'no' as const, label: 'Chưa phù hợp' },
                  { value: 'skip' as const, label: 'Bỏ qua' },
                ].map((opt) => (
                  <label
                    key={opt.value}
                    className={`flex items-center gap-2 px-3 py-2.5 min-h-[42px] rounded-xl border text-[12px] font-medium cursor-pointer transition-colors ${
                      foundSuitable === opt.value
                        ? 'border-[#D89C42] bg-[#D89C42]/12 text-[#F5ECE0]'
                        : 'border-[#F5ECE0]/15 bg-[#110E0B] text-[#C8BBA8]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="foundSuitable"
                      value={opt.value}
                      checked={foundSuitable === opt.value}
                      onChange={() => setFoundSuitable(opt.value)}
                      className="accent-[#D89C42]"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="text-[13px] font-semibold text-[#F5ECE0]">
                2. Đây có phải lần đầu bạn biết đến quán này qua GÓC ĂN NGON?
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { value: 'yes' as const, label: 'Lần đầu biết' },
                  { value: 'no' as const, label: 'Đã biết trước' },
                  { value: 'skip' as const, label: 'Không muốn trả lời' },
                ].map((opt) => (
                  <label
                    key={opt.value}
                    className={`flex items-center gap-2 px-3 py-2.5 min-h-[42px] rounded-xl border text-[12px] font-medium cursor-pointer transition-colors ${
                      firstDiscovery === opt.value
                        ? 'border-[#D89C42] bg-[#D89C42]/12 text-[#F5ECE0]'
                        : 'border-[#F5ECE0]/15 bg-[#110E0B] text-[#C8BBA8]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="firstDiscovery"
                      value={opt.value}
                      checked={firstDiscovery === opt.value}
                      onChange={() => setFirstDiscovery(opt.value)}
                      className="accent-[#D89C42]"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="text-[13px] font-semibold text-[#F5ECE0]">
                3. Bạn đã ghé quán hoặc mua món chưa? (Tự nguyện · Không bắt buộc)
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1.5 rounded-xl border border-[#F5ECE0]/12 bg-[#110E0B] p-3">
                  <span className="block text-[11.5px] font-semibold text-[#B4A796]">Đã ghé quán</span>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { value: 'yes' as const, label: 'Đã ghé' },
                      { value: 'no' as const, label: 'Chưa ghé' },
                      { value: 'skip' as const, label: 'Không trả lời' },
                    ].map((opt) => (
                      <label key={opt.value} className="inline-flex items-center gap-1.5 text-[12px] text-[#E6DDD0] cursor-pointer">
                        <input
                          type="radio"
                          name="selfReportedVisit"
                          value={opt.value}
                          checked={selfReportedVisit === opt.value}
                          onChange={() => setSelfReportedVisit(opt.value)}
                          className="accent-[#D89C42]"
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5 rounded-xl border border-[#F5ECE0]/12 bg-[#110E0B] p-3">
                  <span className="block text-[11.5px] font-semibold text-[#B4A796]">Đã mua món</span>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { value: 'yes' as const, label: 'Đã mua' },
                      { value: 'no' as const, label: 'Chưa mua' },
                      { value: 'skip' as const, label: 'Không trả lời' },
                    ].map((opt) => (
                      <label key={opt.value} className="inline-flex items-center gap-1.5 text-[12px] text-[#E6DDD0] cursor-pointer">
                        <input
                          type="radio"
                          name="purchased"
                          value={opt.value}
                          checked={purchased === opt.value}
                          onChange={() => setPurchased(opt.value)}
                          className="accent-[#D89C42]"
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="text-[13px] font-semibold text-[#F5ECE0]">
                4. Thông tin quán có hữu ích và sát thực tế không?
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { value: 'accurate' as const, label: 'Hữu ích / Chính xác' },
                  { value: 'minor_diff' as const, label: 'Chênh lệch nhỏ' },
                  { value: 'inaccurate' as const, label: 'Sai khác nhiều' },
                ].map((opt) => (
                  <label
                    key={opt.value}
                    className={`flex items-center gap-2 px-3 py-2.5 min-h-[42px] rounded-xl border text-[12px] font-medium cursor-pointer transition-colors ${
                      infoAccuracy === opt.value
                        ? 'border-[#D89C42] bg-[#D89C42]/12 text-[#F5ECE0]'
                        : 'border-[#F5ECE0]/15 bg-[#110E0B] text-[#C8BBA8]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="infoAccuracy"
                      value={opt.value}
                      checked={infoAccuracy === opt.value}
                      onChange={() => setInfoAccuracy(opt.value)}
                      className="accent-[#D89C42]"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="text-[13px] font-semibold text-[#F5ECE0]">
                5. Bạn có mở Google Maps để tra cứu vị trí không?
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { value: 'yes' as const, label: 'Có mở' },
                  { value: 'no' as const, label: 'Không mở' },
                  { value: 'skip' as const, label: 'Không trả lời' },
                ].map((opt) => (
                  <label
                    key={opt.value}
                    className={`flex items-center gap-2 px-3 py-2 min-h-[40px] rounded-xl border text-[12px] font-medium cursor-pointer transition-colors ${
                      openedMaps === opt.value
                        ? 'border-[#D89C42] bg-[#D89C42]/12 text-[#F5ECE0]'
                        : 'border-[#F5ECE0]/15 bg-[#110E0B] text-[#C8BBA8]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="openedMaps"
                      value={opt.value}
                      checked={openedMaps === opt.value}
                      onChange={() => setOpenedMaps(opt.value)}
                      className="accent-[#D89C42]"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="text-[13px] font-semibold text-[#F5ECE0]">
                6. Mức độ hài lòng nội bộ (tùy chọn · không công khai điểm sao)
              </legend>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setRating(rating === num ? null : num)}
                    aria-pressed={rating === num}
                    className={`min-h-[40px] min-w-[44px] px-3 rounded-xl border text-[14px] font-semibold tabular-nums transition-colors cursor-pointer ${
                      rating === num
                        ? 'bg-[#D89C42] border-[#D89C42] text-[#0D0B09]'
                        : 'bg-[#110E0B] border-[#F5ECE0]/15 text-[#E6DDD0] hover:border-[#D89C42]'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="space-y-1.5">
              <label htmlFor="feedback-comment" className="block text-[13px] font-semibold text-[#F5ECE0]">
                Ghi chú thêm (tùy chọn · không cần nêu thông tin cá nhân)
              </label>
              <textarea
                id="feedback-comment"
                rows={3}
                maxLength={500}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Ví dụ: Giá bán đúng niêm yết, phần ăn đầy đặn, phục vụ nhanh..."
                className="w-full rounded-xl border border-[#F5ECE0]/15 bg-[#110E0B] px-3.5 py-2.5 text-[14px] text-[#F5ECE0] placeholder:text-[#7E7366] focus:border-[#D89C42] focus:outline-none"
              />
            </div>

            <p className="text-[12px] text-[#9E9180]">
              Không yêu cầu đăng nhập, không yêu cầu bằng chứng mua hàng. Phản hồi được giữ riêng tư, không hiển thị công khai.
            </p>

            <div className="flex flex-wrap justify-end gap-2.5 pt-3 border-t border-[#F5ECE0]/10">
              <button
                type="button"
                onClick={handleClose}
                className="px-5 py-2.5 min-h-[44px] rounded-full border border-[#F5ECE0]/20 text-[13px] font-semibold text-[#C8BBA8] hover:border-[#D89C42] hover:text-[#F5ECE0] transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[13px] font-semibold hover:bg-[#D89C42] transition-colors cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" aria-hidden="true" />
                <span>Gửi phản hồi tự nguyện</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export function ReportDialog({
  isOpen,
  onClose,
  vendorId,
  vendorName,
  onSubmitted,
}: BaseDialogProps) {
  const [category, setCategory] = useState<LocalDemoReportCategory>('wrong_info');
  const [summary, setSummary] = useState('');
  const [suggestedLocationNote, setSuggestedLocationNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submittedCategory, setSubmittedCategory] = useState<LocalDemoReportCategory | null>(
    null
  );

  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = summary.trim();
    if (cleaned.length < 10) {
      setError('Vui lòng mô tả ngắn gọn ít nhất 10 ký tự để đội kiểm duyệt có đủ thông tin xử lý.');
      return;
    }
    setError(null);

    recordLocalDemoSubmission({
      kind: 'report',
      payload: {
        id: `rp-demo-${Date.now().toString(36)}`,
        vendorId,
        vendorName,
        category,
        summary: cleaned,
        suggestedLocationNote: suggestedLocationNote.trim() || undefined,
        moderationStatus: 'pending_review',
        submittedAt: new Date().toISOString(),
        precautionarySuppressDemo: category === 'suspected_illness',
      },
    });
    void submitCommunityReportToBackend({
      vendorSlug: vendorId,
      vendorName,
      category,
      summary: cleaned,
      suggestedLocationNote: suggestedLocationNote.trim() || undefined,
    });
    setSubmittedCategory(category);
    onSubmitted?.();
  };

  const handleClose = () => {
    setSubmittedCategory(null);
    setSummary('');
    setSuggestedLocationNote('');
    setError(null);
    setCategory('wrong_info');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#090806]/80 backdrop-blur-xs motion-filter-settle"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-dialog-title"
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#161310] text-[#F5ECE0] border border-[#F5ECE0]/15 rounded-2xl p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#F5ECE0]/10 pb-4">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#F29C9C]">
              Báo cáo vấn đề · Kênh riêng tư
            </p>
            <h2
              id="report-dialog-title"
              className="font-display-preview text-[24px] font-medium text-[#F5ECE0] leading-tight"
            >
              Báo cáo về {vendorName}
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={handleClose}
            aria-label="Đóng hộp thoại báo cáo vấn đề"
            className="p-2 min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full border border-[#F5ECE0]/15 text-[#C8BBA8] hover:border-[#D89C42] hover:text-[#D89C42] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {submittedCategory ? (
          <div className="space-y-4">
            {submittedCategory === 'suspected_illness' && (
              <div
                role="alert"
                className="p-4 rounded-xl bg-[#9B2929]/20 border border-[#E06B6B]/50 space-y-2.5 text-[14px] text-[#F5ECE0]"
              >
                <div className="flex items-center gap-2 text-[#FFB4B4] font-bold">
                  <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Hướng dẫn y tế khẩn cấp khi nghi ngờ ngộ độc thực phẩm</span>
                </div>
                <ul className="list-disc pl-5 space-y-1 text-[13px] leading-[1.6] text-[#F5ECE0]">
                  <li>
                    <strong>Ngừng ăn ngay</strong> món nghi ngờ và giữ lại mẫu thực phẩm/hóa đơn nếu có thể.
                  </li>
                  <li>
                    <strong>Đi khám tại cơ sở y tế sớm</strong> nếu có triệu chứng đau bụng, nôn ói, tiêu chảy hoặc sốt.
                  </li>
                  <li>
                    <strong>Gọi cấp cứu 115 ngay lập tức</strong> nếu xuất hiện triệu chứng nặng (khó thở, mất nước nặng, co giật, lơ mơ hoặc sốc phản vệ).
                  </li>
                </ul>
                <p className="text-[12px] text-[#FFB4B4] font-medium">
                  Quy trình V3.0 (BR12): Ở môi trường triển khai thật với cơ sở dữ liệu, báo cáo nghi ngờ ngộ độc sẽ tự động kích hoạt tạm ẩn phòng ngừa hồ sơ ngay lập tức và cảnh báo người phụ trách xử lý sự cố.
                </p>
              </div>
            )}

            <div className="p-4 rounded-xl bg-[#1D1813] border border-[#D89C42]/35 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#D89C42] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1 text-[14px]">
                <p className="font-semibold text-[#F5ECE0]">
                  Đã ghi nhận báo cáo trong phiên kiểm thử cục bộ
                </p>
                <p className="text-[12px] text-[#B4A796] leading-[1.65]">
                  Báo cáo không bao giờ được hiển thị công khai như cáo buộc chưa kiểm chứng. Trong chế độ nguyên mẫu (APP_DATA_MODE=demo), dữ liệu chỉ lưu tạm trong phiên trình duyệt và chưa gửi đến hàng đợi kiểm duyệt máy chủ.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="w-full px-5 py-2.5 min-h-[44px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#D89C42] transition-colors cursor-pointer"
            >
              Đóng
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <fieldset className="space-y-2.5">
              <legend className="text-[13px] font-semibold text-[#F5ECE0]">
                Loại vấn đề cần báo cáo
              </legend>
              <div className="space-y-2">
                {[
                  {
                    value: 'wrong_info' as const,
                    title: 'Thông tin giá, giờ bán hoặc món ăn không đúng',
                    desc: 'Đội khảo sát sẽ kiểm tra và cập nhật lại hồ sơ.',
                  },
                  {
                    value: 'closed_today' as const,
                    title: 'Quán nghỉ bán hôm nay / tạm ngưng hoạt động',
                    desc: 'Ghi nhận ở trạng thái “chưa kiểm duyệt” để tránh ảnh hưởng trạng thái chính thức trước khi xác minh.',
                  },
                  {
                    value: 'relocated' as const,
                    title: 'Quán đã thay đổi vị trí / dời chỗ bán',
                    desc: 'Gắn ghi chú kiểm tra lại vị trí điểm bán cho đội khảo sát — không tự sửa địa chỉ gốc.',
                  },
                  {
                    value: 'not_found' as const,
                    title: 'Không tìm thấy quán tại địa chỉ / mốc nhận diện đã ghi',
                    desc: 'Đánh dấu kiểm tra lại độ chính xác địa chỉ, hẻm hoặc khung giờ bán.',
                  },
                  {
                    value: 'hygiene' as const,
                    title: 'Lo ngại về vệ sinh thực phẩm',
                    desc: 'Lưu riêng tư cho đội kiểm duyệt xem xét, không đăng công khai.',
                  },
                  {
                    value: 'suspected_illness' as const,
                    title: 'Nghi ngờ ngộ độc hoặc phản ứng sức khỏe nghiêm trọng',
                    desc: 'Ưu tiên cao nhất — hiển thị hướng dẫn y tế khẩn cấp 115 và tạm ẩn phòng ngừa ở bản thật.',
                  },
                ].map((opt) => (
                  <label
                    key={opt.value}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                      category === opt.value
                        ? opt.value === 'suspected_illness'
                          ? 'border-[#E06B6B] bg-[#9B2929]/18'
                          : 'border-[#D89C42] bg-[#D89C42]/12'
                        : 'border-[#F5ECE0]/15 bg-[#110E0B]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="reportCategory"
                      value={opt.value}
                      checked={category === opt.value}
                      onChange={() => setCategory(opt.value)}
                      className="mt-1 accent-[#D89C42]"
                    />
                    <div className="space-y-0.5">
                      <span className="block text-[13px] font-semibold text-[#F5ECE0]">
                        {opt.title}
                      </span>
                      <span className="block text-[12px] text-[#9E9180]">{opt.desc}</span>
                    </div>
                  </label>
                ))}
              </div>
            </fieldset>

            {(category === 'relocated' || category === 'not_found') && (
              <div className="space-y-1.5">
                <label
                  htmlFor="report-location-note"
                  className="block text-[13px] font-semibold text-[#F5ECE0]"
                >
                  Gợi ý mốc nhận diện / vị trí mới (tùy chọn — chỉ để đội khảo sát đối chiếu)
                </label>
                <input
                  id="report-location-note"
                  type="text"
                  maxLength={200}
                  value={suggestedLocationNote}
                  onChange={(e) => setSuggestedLocationNote(e.target.value)}
                  placeholder="VD: Dời sang đầu hẻm đối diện cổng D5 hoặc góc Nguyễn Gia Trí..."
                  className="w-full rounded-xl border border-[#F5ECE0]/15 bg-[#110E0B] px-3.5 py-2.5 text-[13px] text-[#F5ECE0] placeholder:text-[#7E7366] focus:border-[#D89C42] focus:outline-none"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="report-summary" className="block text-[13px] font-semibold text-[#F5ECE0]">
                Mô tả chi tiết sự việc <span className="text-[#F29C9C]">*</span>
              </label>
              <textarea
                id="report-summary"
                required
                rows={4}
                maxLength={1000}
                value={summary}
                onChange={(e) => {
                  setSummary(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Ghi rõ thời điểm gặp vấn đề và nội dung cần kiểm tra (có thể gửi ẩn danh, không cần nêu thông tin cá nhân)..."
                className="w-full rounded-xl border border-[#F5ECE0]/15 bg-[#110E0B] px-3.5 py-2.5 text-[14px] text-[#F5ECE0] placeholder:text-[#7E7366] focus:border-[#D89C42] focus:outline-none"
              />
              {error && (
                <p role="alert" className="text-[12px] font-semibold text-[#FFB4B4]">
                  {error}
                </p>
              )}
            </div>

            <p className="text-[12px] text-[#9E9180]">
              Không yêu cầu thông tin liên hệ. Ở chế độ demo, báo cáo chỉ ghi nhận trong phiên trình duyệt và chưa gửi đến Supabase.
            </p>

            <div className="flex flex-wrap justify-end gap-2.5 pt-3 border-t border-[#F5ECE0]/10">
              <button
                type="button"
                onClick={handleClose}
                className="px-5 py-2.5 min-h-[44px] rounded-full border border-[#F5ECE0]/20 text-[13px] font-semibold text-[#C8BBA8] hover:border-[#D89C42] hover:text-[#F5ECE0] transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-[#B53434] text-[#F5ECE0] text-[13px] font-semibold hover:bg-[#9B2929] transition-colors cursor-pointer"
              >
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                <span>Gửi báo cáo mẫu</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
