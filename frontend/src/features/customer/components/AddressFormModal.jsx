import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";

import Button from "@/components/common/Button";
import Input from "@/components/common/Input";
import LocationMapPicker from "@/components/common/LocationMapPicker";
import Modal from "@/components/common/Modal";
import { addressSchema } from "@/features/customer/schemas/addressSchema";

const EMPTY_VALUES = {
  receiverName: "",
  label: "",
  province: "",
  district: "",
  ward: "",
  detail: "",
  latitude: "",
  longitude: "",
  postalCode: "",
  isDefault: false,
};

export default function AddressFormModal({
  isOpen,
  onClose,
  initialAddress = null,
  onSubmit,
  isSubmitting = false,
}) {
  const isEditing = Boolean(initialAddress?._id);
  const isCurrentlyDefault = Boolean(initialAddress?.isDefault);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(addressSchema),
    defaultValues: EMPTY_VALUES,
  });

  const latitude = useWatch({ control, name: "latitude" });
  const longitude = useWatch({ control, name: "longitude" });

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    if (initialAddress) {
      reset({
        receiverName: initialAddress.receiverName || "",
        label: initialAddress.label || "",
        province: initialAddress.province || "",
        district: initialAddress.district || "",
        ward: initialAddress.ward || "",
        detail: initialAddress.detail || "",
        latitude: initialAddress.latitude ?? "",
        longitude: initialAddress.longitude ?? "",
        postalCode: initialAddress.postalCode || "",
        isDefault: Boolean(initialAddress.isDefault),
      });
    } else {
      reset(EMPTY_VALUES);
    }
  }, [initialAddress, isOpen, reset]);

  const handleCoordsChange = ({ latitude: nextLat, longitude: nextLng }) => {
    setValue("latitude", nextLat, { shouldValidate: true, shouldDirty: true });
    setValue("longitude", nextLng, { shouldValidate: true, shouldDirty: true });
  };

  const handlePlaceSelect = (place) => {
    const current = getValues();
    if (place.province && !current.province) {
      setValue("province", place.province, { shouldValidate: true });
    }
    if (place.district && !current.district) {
      setValue("district", place.district, { shouldValidate: true });
    }
    if (place.ward && !current.ward) {
      setValue("ward", place.ward, { shouldValidate: true });
    }
    if (place.detail && !current.detail) {
      setValue("detail", place.detail, { shouldValidate: true });
    }
    if (place.postalCode && !current.postalCode) {
      setValue("postalCode", place.postalCode);
    }
  };

  const submitForm = (values) => {
    const payload = {
      receiverName: values.receiverName.trim(),
      label: values.label?.trim() || "",
      province: values.province.trim(),
      district: values.district.trim(),
      ward: values.ward.trim(),
      detail: values.detail.trim(),
      latitude: Number(values.latitude),
      longitude: Number(values.longitude),
      postalCode: values.postalCode?.trim() || "",
      isDefault: isCurrentlyDefault ? true : Boolean(values.isDefault),
    };
    onSubmit(payload);
  };

  const coordError = errors.latitude?.message || errors.longitude?.message;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={isEditing ? "Cập nhật địa chỉ lấy hàng" : "Thêm địa chỉ lấy hàng"}
      description="Lưu địa chỉ kho hoặc điểm lấy hàng kèm vị trí trên bản đồ để chọn nhanh khi tạo đơn và ước tính cước."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Hủy
          </Button>
          <Button
            type="submit"
            form="address-form"
            isLoading={isSubmitting}
          >
            {isEditing ? "Lưu thay đổi" : "Lưu địa chỉ"}
          </Button>
        </>
      }
    >
      <form
        id="address-form"
        onSubmit={handleSubmit(submitForm)}
        className="space-y-5"
        noValidate
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Tên người liên hệ / kho gửi *"
            placeholder="Ví dụ: Nguyễn Văn A - Kho chính"
            error={errors.receiverName?.message}
            {...register("receiverName")}
          />
          <Input
            label="Nhãn gợi nhớ"
            placeholder="Ví dụ: Kho chính, Chi nhánh Quận 7"
            error={errors.label?.message}
            {...register("label")}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            label="Tỉnh / Thành phố *"
            placeholder="Nhập Tỉnh/Thành phố"
            error={errors.province?.message}
            {...register("province")}
          />
          <Input
            label="Quận / Huyện *"
            placeholder="Nhập Quận/Huyện"
            error={errors.district?.message}
            {...register("district")}
          />
          <Input
            label="Phường / Xã *"
            placeholder="Nhập Phường/Xã"
            error={errors.ward?.message}
            {...register("ward")}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            containerClassName="sm:col-span-2"
            label="Địa chỉ chi tiết *"
            placeholder="Số nhà, tên đường, tòa nhà hoặc khu công nghiệp"
            error={errors.detail?.message}
            {...register("detail")}
          />
          <Input
            label="Mã bưu chính"
            placeholder="Tùy chọn (ví dụ: 700000)"
            error={errors.postalCode?.message}
            {...register("postalCode")}
          />
        </div>

        <LocationMapPicker
          label="Ghim vị trí lấy hàng trên bản đồ *"
          latitude={latitude}
          longitude={longitude}
          onChange={handleCoordsChange}
          onSelectPlace={handlePlaceSelect}
          error={coordError}
          heightClass="h-56"
        />

        <div className="rounded-lg border border-border-subtle bg-surface-muted px-4 py-3">
          <label className="flex items-start gap-2.5 text-sm text-ink-primary">
            <input
              type="checkbox"
              disabled={isCurrentlyDefault}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              {...register("isDefault")}
            />
            <span>
              <span className="font-medium">Đặt làm địa chỉ mặc định</span>
              {isCurrentlyDefault && (
                <span className="mt-0.5 block text-xs text-ink-muted">
                  Địa chỉ này đang là mặc định. Hãy đặt địa chỉ khác làm mặc
                  định nếu muốn thay đổi.
                </span>
              )}
            </span>
          </label>
        </div>
      </form>
    </Modal>
  );
}
