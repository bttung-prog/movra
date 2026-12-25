import { useState } from "react";

import Button from "@/components/common/Button";
import Modal from "@/components/common/Modal";
import Textarea from "@/components/common/Textarea";

function CancelOrderForm({ order, onConfirm }) {
  const [reason, setReason] = useState("");

  const handleSubmit = (event) => {
    event.preventDefault();
    onConfirm({ reason: reason.trim() });
  };

  return (
    <form id="cancel-order-form" onSubmit={handleSubmit} className="space-y-4">
      {order?.paymentMethod === "wallet_balance" &&
        Number(order?.shippingFeePaidAmount) > 0 && (
          <div className="rounded-lg border border-brand-200 bg-brand-50 p-3 text-xs text-brand-900">
            Cước vận chuyển đã thanh toán bằng ví của đơn này sẽ được hệ thống
            tự động hoàn về số dư ví sau khi hủy.
          </div>
        )}

      <Textarea
        label="Lý do hủy đơn (tùy chọn)"
        placeholder="Nhập lý do hủy để bộ phận điều phối nắm thông tin..."
        rows={3}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
    </form>
  );
}

export default function CancelOrderModal({
  isOpen,
  onClose,
  order,
  onConfirm,
  isSubmitting = false,
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      title={`Hủy đơn hàng ${order?.orderCode || ""}`}
      description="Bạn chỉ có thể hủy đơn khi hàng chưa được tài xế lấy. Thao tác này không thể hoàn tác."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Quay lại
          </Button>
          <Button
            type="submit"
            form="cancel-order-form"
            isLoading={isSubmitting}
            className="bg-danger hover:bg-red-700 active:bg-red-800"
          >
            Xác nhận hủy đơn
          </Button>
        </>
      }
    >
      {isOpen && (
        <CancelOrderForm
          key={order?._id || "cancel-form"}
          order={order}
          onConfirm={onConfirm}
        />
      )}
    </Modal>
  );
}
