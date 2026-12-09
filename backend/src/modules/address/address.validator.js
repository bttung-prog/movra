import Joi from "joi";

const objectId = Joi.string()
  .regex(/^[0-9a-fA-F]{24}$/)
  .messages({
    "string.pattern.base": "Định dạng ID không hợp lệ",
    "any.required": "ID là bắt buộc",
  });

const normalizeOptionalStrings = (value) => {
  if (value.label === "") {
    value.label = null;
  }
  if (value.postalCode === "") {
    value.postalCode = null;
  }
  return value;
};

const fields = {
  receiverName: Joi.string().trim().max(100).messages({
    "string.base": "Tên người nhận phải là chuỗi ký tự",
    "string.empty": "Tên người nhận không được để trống",
    "any.required": "Tên người nhận là bắt buộc",
    "string.max": "Tên người nhận không được vượt quá 100 ký tự",
  }),
  label: Joi.string().trim().max(100).allow(null, "").messages({
    "string.base": "Nhãn địa chỉ phải là chuỗi ký tự",
    "string.max": "Nhãn địa chỉ không được vượt quá 100 ký tự",
  }),
  province: Joi.string().trim().max(100).messages({
    "string.base": "Tỉnh/Thành phố phải là chuỗi ký tự",
    "string.empty": "Tỉnh/Thành phố không được để trống",
    "any.required": "Tỉnh/Thành phố là bắt buộc",
    "string.max": "Tỉnh/Thành phố không được vượt quá 100 ký tự",
  }),
  district: Joi.string().trim().max(100).messages({
    "string.base": "Quận/Huyện phải là chuỗi ký tự",
    "string.empty": "Quận/Huyện không được để trống",
    "any.required": "Quận/Huyện là bắt buộc",
    "string.max": "Quận/Huyện không được vượt quá 100 ký tự",
  }),
  ward: Joi.string().trim().max(100).messages({
    "string.base": "Phường/Xã phải là chuỗi ký tự",
    "string.empty": "Phường/Xã không được để trống",
    "any.required": "Phường/Xã là bắt buộc",
    "string.max": "Phường/Xã không được vượt quá 100 ký tự",
  }),
  detail: Joi.string().trim().max(500).messages({
    "string.base": "Địa chỉ chi tiết phải là chuỗi ký tự",
    "string.empty": "Địa chỉ chi tiết không được để trống",
    "any.required": "Địa chỉ chi tiết là bắt buộc",
    "string.max": "Địa chỉ chi tiết không được vượt quá 500 ký tự",
  }),
  latitude: Joi.number().min(-90).max(90).messages({
    "number.base": "Vĩ độ phải là số",
    "any.required": "Vĩ độ là bắt buộc",
    "number.min": "Vĩ độ phải lớn hơn hoặc bằng -90",
    "number.max": "Vĩ độ phải nhỏ hơn hoặc bằng 90",
  }),
  longitude: Joi.number().min(-180).max(180).messages({
    "number.base": "Kinh độ phải là số",
    "any.required": "Kinh độ là bắt buộc",
    "number.min": "Kinh độ phải lớn hơn hoặc bằng -180",
    "number.max": "Kinh độ phải nhỏ hơn hoặc bằng 180",
  }),
  postalCode: Joi.string().trim().max(10).allow(null, "").messages({
    "string.base": "Mã bưu chính phải là chuỗi ký tự",
    "string.max": "Mã bưu chính không được vượt quá 10 ký tự",
  }),
  isDefault: Joi.boolean().messages({
    "boolean.base": "Trạng thái mặc định phải là giá trị đúng/sai (boolean)",
  }),
};

const createSchema = Joi.object({
  receiverName: fields.receiverName.required(),
  label: fields.label.optional(),
  province: fields.province.required(),
  district: fields.district.required(),
  ward: fields.ward.required(),
  detail: fields.detail.required(),
  latitude: fields.latitude.required(),
  longitude: fields.longitude.required(),
  postalCode: fields.postalCode.optional(),
  isDefault: fields.isDefault.default(false),
}).custom(normalizeOptionalStrings);

const updateSchema = Joi.object({
  receiverName: fields.receiverName.optional(),
  label: fields.label.optional(),
  province: fields.province.optional(),
  district: fields.district.optional(),
  ward: fields.ward.optional(),
  detail: fields.detail.optional(),
  latitude: fields.latitude.optional(),
  longitude: fields.longitude.optional(),
  postalCode: fields.postalCode.optional(),
  isDefault: fields.isDefault.optional(),
})
  .min(1)
  .with("latitude", "longitude")
  .with("longitude", "latitude")
  .custom(normalizeOptionalStrings)
  .messages({
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
    "object.with": "Vĩ độ và kinh độ phải được cung cấp cùng nhau",
  });

const idParamSchema = Joi.object({
  addressId: objectId.required(),
});

export default {
  createSchema,
  updateSchema,
  idParamSchema,
};
