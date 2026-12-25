import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import Badge from "@/components/common/Badge";
import Button from "@/components/common/Button";
import EmptyState from "@/components/common/EmptyState";
import ErrorState from "@/components/common/ErrorState";
import Modal from "@/components/common/Modal";
import { SkeletonBlock } from "@/components/common/Skeleton";
import { addressApi } from "@/features/customer/api/addressApi";
import AddressFormModal from "@/features/customer/components/AddressFormModal";
import { getApiErrorMessage } from "@/lib/axios";
import { formatFullAddress } from "@/lib/formatters";

export default function AddressesPage() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState(null);
  const [deletingAddress, setDeletingAddress] = useState(null);

  const {
    data: addresses = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["customer", "addresses"],
    queryFn: addressApi.getAll,
  });

  const invalidateAddresses = () => {
    queryClient.invalidateQueries({ queryKey: ["customer", "addresses"] });
  };

  const createMutation = useMutation({
    mutationFn: addressApi.create,
    onSuccess: () => {
      toast.success("Đã thêm địa chỉ mới");
      invalidateAddresses();
      setModalOpen(false);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Không thể thêm địa chỉ"));
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => addressApi.update(id, payload),
    onSuccess: () => {
      toast.success("Đã cập nhật địa chỉ");
      invalidateAddresses();
      setModalOpen(false);
      setEditingAddress(null);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Không thể cập nhật địa chỉ"));
    },
  });

  const setDefaultMutation = useMutation({
    mutationFn: addressApi.setDefault,
    onSuccess: () => {
      toast.success("Đã thay đổi địa chỉ mặc định");
      invalidateAddresses();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Không thể đặt làm mặc định"));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: addressApi.remove,
    onSuccess: () => {
      toast.success("Đã xóa địa chỉ");
      invalidateAddresses();
      setDeletingAddress(null);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Không thể xóa địa chỉ"));
    },
  });

  const filteredAddresses = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    const sorted = [...addresses].sort(
      (a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)),
    );

    if (!keyword) {
      return sorted;
    }

    return sorted.filter((item) => {
      const fullText = [
        item.label,
        item.receiverName,
        formatFullAddress(item),
        item.postalCode,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return fullText.includes(keyword);
    });
  }, [addresses, searchTerm]);

  const handleOpenCreate = () => {
    setEditingAddress(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (address) => {
    setEditingAddress(address);
    setModalOpen(true);
  };

  const handleSubmitForm = (payload) => {
    if (editingAddress?._id) {
      updateMutation.mutate({ id: editingAddress._id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
          Sổ địa chỉ lấy hàng
        </h1>

        <Button onClick={handleOpenCreate}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Thêm địa chỉ mới
        </Button>
      </div>

      {/* Filter Bar */}
      {addresses.length > 0 && (
        <div className="relative max-w-md">
          <label htmlFor="address-search" className="sr-only">
            Tìm kiếm trong sổ địa chỉ
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="address-search"
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Tìm theo nhãn, tên người liên hệ hoặc địa chỉ..."
            className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-4 pl-10 text-sm text-ink-primary placeholder:text-slate-400 focus:border-brand-600 focus:ring-4 focus:ring-brand-100 focus:outline-none"
          />
        </div>
      )}

      {/* States */}
      {isLoading ? (
        <div
          aria-busy="true"
          aria-label="Đang tải sổ địa chỉ"
          className="grid grid-cols-1 gap-4 md:grid-cols-2"
        >
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="space-y-3 rounded-xl border border-border-subtle bg-surface p-5"
            >
              <SkeletonBlock className="h-5 w-1/3" />
              <SkeletonBlock className="h-4 w-2/3" />
              <SkeletonBlock className="h-4 w-full" />
              <SkeletonBlock className="h-9 w-1/2" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          title="Không thể tải sổ địa chỉ"
          message={getApiErrorMessage(error)}
          onRetry={refetch}
        />
      ) : addresses.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="Chưa có địa chỉ lấy hàng nào được lưu"
          description="Lưu sẵn địa chỉ kho hàng hoặc chi nhánh gửi hàng của bạn để chọn nhanh khi tạo đơn vận chuyển."
          action={
            <Button onClick={handleOpenCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Thêm địa chỉ đầu tiên
            </Button>
          }
        />
      ) : filteredAddresses.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Không tìm thấy địa chỉ phù hợp"
          description={`Không có địa chỉ nào khớp với từ khóa "${searchTerm}".`}
          action={
            <Button variant="outline" onClick={() => setSearchTerm("")}>
              Xóa bộ lọc tìm kiếm
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredAddresses.map((address) => {
            const isSettingThisDefault =
              setDefaultMutation.isPending &&
              setDefaultMutation.variables === address._id;

            return (
              <article
                key={address._id}
                className="flex flex-col justify-between rounded-xl border border-border-subtle bg-surface p-5"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-ink-primary">
                        {address.label || address.receiverName}
                      </h2>
                      {address.isDefault && (
                        <Badge tone="info">Mặc định</Badge>
                      )}
                    </div>
                  </div>

                  {address.label && (
                    <p className="text-sm font-medium text-slate-700">
                      Người liên hệ: {address.receiverName}
                    </p>
                  )}

                  <p className="text-sm leading-relaxed text-ink-secondary">
                    {formatFullAddress(address)}
                  </p>

                  <p className="text-xs text-ink-muted">
                    Tọa độ: {address.latitude}, {address.longitude}
                    {address.postalCode ? ` · Mã bưu chính: ${address.postalCode}` : ""}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border-subtle pt-4">
                  {!address.isDefault && (
                    <Button
                      variant="outline"
                      size="sm"
                      isLoading={isSettingThisDefault}
                      onClick={() => setDefaultMutation.mutate(address._id)}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Đặt mặc định
                    </Button>
                  )}

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleOpenEdit(address)}
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    Chỉnh sửa
                  </Button>

                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={address.isDefault}
                    title={
                      address.isDefault
                        ? "Không thể xóa địa chỉ đang là mặc định"
                        : "Xóa địa chỉ"
                    }
                    onClick={() => setDeletingAddress(address)}
                    className="text-danger hover:bg-red-50 hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Xóa
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <AddressFormModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingAddress(null);
        }}
        initialAddress={editingAddress}
        onSubmit={handleSubmitForm}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
      />

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deletingAddress)}
        onClose={() => setDeletingAddress(null)}
        size="sm"
        title="Xác nhận xóa địa chỉ"
        description="Địa chỉ đã xóa sẽ không còn xuất hiện trong danh sách chọn nhanh khi tạo đơn hàng."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setDeletingAddress(null)}
              disabled={deleteMutation.isPending}
            >
              Giữ lại
            </Button>
            <Button
              isLoading={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(deletingAddress._id)}
              className="bg-danger hover:bg-red-700 active:bg-red-800"
            >
              Xóa địa chỉ
            </Button>
          </>
        }
      >
        {deletingAddress && (
          <div className="rounded-lg border border-border-subtle bg-surface-muted p-3.5 text-sm">
            <p className="font-semibold text-ink-primary">
              {deletingAddress.label || deletingAddress.receiverName}
            </p>
            <p className="mt-1 text-ink-secondary">
              {formatFullAddress(deletingAddress)}
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
