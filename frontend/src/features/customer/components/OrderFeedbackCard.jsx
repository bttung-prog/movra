import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquare, Send, Star } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import Badge from "@/components/common/Badge";
import Button from "@/components/common/Button";
import ErrorState from "@/components/common/ErrorState";
import { SkeletonBlock } from "@/components/common/Skeleton";
import Textarea from "@/components/common/Textarea";
import { feedbackApi } from "@/features/customer/api/feedbackApi";
import {
  FEEDBACK_QUICK_TAGS,
  RATING_LABELS,
} from "@/features/customer/constants/feedbackConfig";
import { createFeedbackSchema } from "@/features/customer/schemas/feedbackSchema";
import { getApiErrorMessage } from "@/lib/axios";
import { formatDateTime } from "@/lib/formatters";
import { cn } from "@/lib/utils";

const STAR_VALUES = [1, 2, 3, 4, 5];

function StarDisplay({ rating }) {
  return (
    <div
      className="inline-flex items-center gap-0.5"
      aria-label={`Đánh giá ${rating} trên 5 sao`}
    >
      {STAR_VALUES.map((star) => (
        <Star
          key={star}
          className={cn(
            "h-4 w-4",
            star <= rating
              ? "fill-amber-400 text-amber-500"
              : "text-slate-300",
          )}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

export default function OrderFeedbackCard({ order }) {
  const queryClient = useQueryClient();

  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(createFeedbackSchema),
    defaultValues: {
      rating: 5,
      tags: [],
      comment: "",
    },
  });

  const selectedRating = useWatch({ control, name: "rating" });
  const selectedTags = useWatch({ control, name: "tags" }) || [];

  const {
    data: existingFeedback,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["customer", "feedback", "order", order?._id],
    queryFn: () => feedbackApi.getByOrderId(order._id),
    enabled: Boolean(order?._id && order?.isFeedbacked),
  });

  const createMutation = useMutation({
    mutationFn: (values) =>
      feedbackApi.create({
        orderId: order._id,
        rating: values.rating,
        tags: values.tags ?? [],
        comment: values.comment?.trim() ?? "",
      }),
    onSuccess: (createdFeedback) => {
      toast.success("Cảm ơn bạn đã gửi đánh giá dịch vụ");
      queryClient.setQueryData(
        ["customer", "feedback", "order", order._id],
        createdFeedback,
      );
      queryClient.invalidateQueries({
        queryKey: ["customer", "order", order._id],
      });
      queryClient.invalidateQueries({ queryKey: ["customer", "feedbacks"] });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Không thể gửi đánh giá lúc này"));
    },
  });

  if (!order || order.status !== "delivered") {
    return null;
  }

  const toggleTag = (tag) => {
    const nextTags = selectedTags.includes(tag)
      ? selectedTags.filter((item) => item !== tag)
      : [...selectedTags, tag];
    setValue("tags", nextTags, { shouldDirty: true });
  };

  return (
    <section className="rounded-xl border border-border-subtle bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-ink-primary">
          <MessageSquare
            className="h-4 w-4 text-brand-600"
            aria-hidden="true"
          />
          Đánh giá dịch vụ giao hàng
        </h2>
        {order.isFeedbacked && <Badge tone="success">Đã đánh giá</Badge>}
      </div>

      {order.isFeedbacked ? (
        isLoading ? (
          <div className="mt-4 space-y-3" aria-busy="true">
            <SkeletonBlock className="h-5 w-40" />
            <SkeletonBlock className="h-14 w-full" />
          </div>
        ) : isError ? (
          <div className="mt-4">
            <ErrorState
              title="Không thể tải đánh giá của đơn hàng"
              message={getApiErrorMessage(error)}
              onRetry={refetch}
            />
          </div>
        ) : existingFeedback ? (
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <StarDisplay rating={existingFeedback.rating} />
                <span className="font-semibold text-ink-primary">
                  {existingFeedback.rating}/5 ·{" "}
                  {RATING_LABELS[existingFeedback.rating] || ""}
                </span>
              </div>
              <span className="text-xs text-ink-muted">
                {formatDateTime(existingFeedback.createdAt)}
              </span>
            </div>

            {existingFeedback.driverId && (
              <p className="text-xs text-ink-secondary">
                Tài xế phụ trách:{" "}
                <strong className="text-ink-primary">
                  {existingFeedback.driverId.userId?.fullName ||
                    existingFeedback.driverId.driverCode}
                </strong>
              </p>
            )}

            {existingFeedback.tags?.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {existingFeedback.tags.map((tag) => (
                  <Badge key={tag} tone="neutral">
                    {tag}
                  </Badge>
                ))}
              </div>
            )}

            {existingFeedback.comment && (
              <p className="leading-relaxed text-ink-secondary">
                {existingFeedback.comment}
              </p>
            )}

            {existingFeedback.driverResponse && (
              <div className="rounded-lg border-l-2 border-brand-600 bg-surface-muted px-3.5 py-2.5">
                <p className="text-xs font-semibold text-ink-primary">
                  Phản hồi từ Movra
                </p>
                <p className="mt-1 text-sm text-ink-secondary">
                  {existingFeedback.driverResponse}
                </p>
              </div>
            )}
          </div>
        ) : null
      ) : (
        <form
          onSubmit={handleSubmit((values) => createMutation.mutate(values))}
          className="mt-4 space-y-4"
          noValidate
        >
          <p className="text-sm text-ink-secondary">
            Đơn hàng đã giao thành công. Chia sẻ trải nghiệm thực tế của bạn để
            Movra cải thiện chất lượng vận chuyển.
          </p>

          {/* Star Selector */}
          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-slate-700">
              Mức độ hài lòng <span className="text-danger">*</span>
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <div
                role="radiogroup"
                aria-label="Chọn số sao đánh giá"
                className="inline-flex items-center gap-1"
              >
                {STAR_VALUES.map((star) => {
                  const isActive = star <= selectedRating;
                  return (
                    <button
                      key={star}
                      type="button"
                      role="radio"
                      aria-checked={selectedRating === star}
                      aria-label={`${star} sao - ${RATING_LABELS[star]}`}
                      onClick={() =>
                        setValue("rating", star, { shouldValidate: true })
                      }
                      className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-amber-50 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none"
                    >
                      <Star
                        className={cn(
                          "h-6 w-6 transition-colors",
                          isActive
                            ? "fill-amber-400 text-amber-500"
                            : "text-slate-300",
                        )}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
              <span className="text-sm font-medium text-ink-primary">
                {selectedRating}/5 · {RATING_LABELS[selectedRating]}
              </span>
            </div>
            {errors.rating && (
              <p className="text-xs font-medium text-danger">
                {errors.rating.message}
              </p>
            )}
          </div>

          {/* Quick Tags */}
          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-slate-700">
              Điểm nổi bật hoặc cần cải thiện (chọn nhiều)
            </span>
            <div className="flex flex-wrap gap-2">
              {FEEDBACK_QUICK_TAGS.map((tag) => {
                const isSelected = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => toggleTag(tag)}
                    className={cn(
                      "inline-flex min-h-9 cursor-pointer items-center rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none",
                      isSelected
                        ? "border-brand-600 bg-brand-50 text-brand-800"
                        : "border-slate-300 bg-white text-ink-secondary hover:bg-slate-50",
                    )}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <Textarea
            label="Nhận xét chi tiết (không bắt buộc)"
            rows={3}
            placeholder="Ví dụ: Tài xế gọi trước khi giao, hàng hóa nguyên vẹn đúng hẹn..."
            error={errors.comment?.message}
            {...register("comment")}
          />

          <div className="flex justify-end">
            <Button type="submit" isLoading={createMutation.isPending}>
              <Send className="h-4 w-4" aria-hidden="true" />
              Gửi đánh giá
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
