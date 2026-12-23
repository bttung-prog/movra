import Warehouse from "../../modules/warehouse/warehouse.js";
import GoodsCategory from "../../modules/goodsCategory/goodsCategory.js";
import ShippingRate from "../../modules/pricing/pricing.js";
import VehicleType from "../../modules/vehicle/vehicle_type.js";
import Vehicle from "../../modules/vehicle/vehicle.js";

import { WAREHOUSE_STATUSES } from "../../constants/warehouse/warehouseStatuses.js";
import { SERVICE_TYPES } from "../../constants/pricing/serviceTypes.js";
import { VEHICLE_STATUSES } from "../../constants/vehicle/vehicleStatuses.js";

import { daysAgo, daysFromNow } from "../utils/seedHelpers.js";

export const seedMasterData = async () => {
  // 1. Warehouses (3 major Vietnamese hubs with real GPS coordinates)
  const warehouseDocs = await Warehouse.insertMany([
    {
      warehouseName: "Kho Trung Tâm TP.HCM - Cát Lái",
      warehouseAddress:
        "Số 1295 Nguyễn Thị Định, Phường Cát Lái, TP. Thủ Đức, TP. Hồ Chí Minh",
      latitude: 10.7689,
      longitude: 106.7915,
      status: WAREHOUSE_STATUSES.ACTIVE,
      createdAt: daysAgo(120),
      updatedAt: daysAgo(5),
    },
    {
      warehouseName: "Kho Trung Chuyển Đà Nẵng - Hòa Khánh",
      warehouseAddress:
        "Đường số 6, KCN Hòa Khánh, Quận Liên Chiểu, TP. Đà Nẵng",
      latitude: 16.0774,
      longitude: 108.1516,
      status: WAREHOUSE_STATUSES.ACTIVE,
      createdAt: daysAgo(115),
      updatedAt: daysAgo(4),
    },
    {
      warehouseName: "Kho Miền Bắc Hà Nội - Gia Lâm",
      warehouseAddress:
        "KCN Ninh Hiệp, Xã Ninh Hiệp, Huyện Gia Lâm, TP. Hà Nội",
      latitude: 21.0842,
      longitude: 105.9488,
      status: WAREHOUSE_STATUSES.ACTIVE,
      createdAt: daysAgo(110),
      updatedAt: daysAgo(3),
    },
  ]);

  const warehouses = {
    hcm: warehouseDocs[0],
    dn: warehouseDocs[1],
    hn: warehouseDocs[2],
    all: warehouseDocs,
  };

  // 2. Goods Categories
  const categoryDocs = await GoodsCategory.insertMany([
    {
      goodsCategoryName: "Điện tử & Linh kiện",
      description:
        "Thiết bị điện tử, máy tính, linh kiện bo mạch dễ hư hại do va đập hoặc ẩm ướt",
      createdAt: daysAgo(100),
      updatedAt: daysAgo(20),
    },
    {
      goodsCategoryName: "Thời trang & May mặc",
      description:
        "Quần áo, giày dép, phụ kiện dệt may đóng thùng carton tiêu chuẩn",
      createdAt: daysAgo(100),
      updatedAt: daysAgo(20),
    },
    {
      goodsCategoryName: "Thực phẩm khô & Đồ uống",
      description:
        "Hàng tiêu dùng nhanh (FMCG), cà phê, trà, đồ uống đóng thùng",
      createdAt: daysAgo(100),
      updatedAt: daysAgo(20),
    },
    {
      goodsCategoryName: "Dược phẩm & Thiết bị y tế",
      description:
        "Vật tư y tế, thực phẩm chức năng, dược phẩm yêu cầu bảo quản chuẩn",
      createdAt: daysAgo(100),
      updatedAt: daysAgo(20),
    },
    {
      goodsCategoryName: "Nội thất & Gia dụng",
      description:
        "Đồ gia dụng, thiết bị bếp, hàng cồng kềnh cần xe tải thùng kín",
      createdAt: daysAgo(100),
      updatedAt: daysAgo(20),
    },
    {
      goodsCategoryName: "Thiết bị công nghiệp",
      description:
        "Phụ tùng cơ khí, motor, máy nén và vật tư nhà máy có tải trọng lớn",
      createdAt: daysAgo(100),
      updatedAt: daysAgo(20),
    },
  ]);

  const categories = {
    electronics: categoryDocs[0],
    fashion: categoryDocs[1],
    fmcg: categoryDocs[2],
    pharma: categoryDocs[3],
    home: categoryDocs[4],
    industrial: categoryDocs[5],
    all: categoryDocs,
  };

  // 3. Shipping Rates (Standard, Express, Same-Day active + 1 legacy inactive)
  const shippingRateDocs = await ShippingRate.insertMany([
    {
      name: "Bảng giá Tiêu chuẩn B2B 2026",
      serviceType: SERVICE_TYPES.STANDARD,
      basePrice: 35000,
      baseWeight: 2000, // 2 kg
      extraWeightPrice: 4500,
      baseDistance: 10,
      extraDistancePrice: 1200,
      categorySurcharges: [
        {
          goodsCategoryId: categories.electronics._id,
          surchargePercentage: 10,
          surchargeFixed: 15000,
        },
        {
          goodsCategoryId: categories.pharma._id,
          surchargePercentage: 12,
          surchargeFixed: 20000,
        },
        {
          goodsCategoryId: categories.industrial._id,
          surchargePercentage: 8,
          surchargeFixed: 25000,
        },
      ],
      isActive: true,
      description:
        "Cước vận chuyển tiêu chuẩn liên vùng và nội vùng cho khách hàng doanh nghiệp.",
      createdAt: daysAgo(90),
      updatedAt: daysAgo(10),
    },
    {
      name: "Bảng giá Chuyển phát nhanh B2B 2026",
      serviceType: SERVICE_TYPES.EXPRESS,
      basePrice: 65000,
      baseWeight: 2000,
      extraWeightPrice: 7000,
      baseDistance: 10,
      extraDistancePrice: 2000,
      categorySurcharges: [
        {
          goodsCategoryId: categories.electronics._id,
          surchargePercentage: 12,
          surchargeFixed: 20000,
        },
        {
          goodsCategoryId: categories.pharma._id,
          surchargePercentage: 15,
          surchargeFixed: 25000,
        },
      ],
      isActive: true,
      description:
        "Ưu tiên ghép chuyến nhanh, cam kết giao sớm hơn 30% so với tiêu chuẩn.",
      createdAt: daysAgo(90),
      updatedAt: daysAgo(10),
    },
    {
      name: "Bảng giá Giao hỏa tốc trong ngày 2026",
      serviceType: SERVICE_TYPES.SAME_DAY,
      basePrice: 120000,
      baseWeight: 2000,
      extraWeightPrice: 10000,
      baseDistance: 5,
      extraDistancePrice: 4500,
      categorySurcharges: [
        {
          goodsCategoryId: categories.pharma._id,
          surchargePercentage: 15,
          surchargeFixed: 30000,
        },
      ],
      isActive: true,
      description:
        "Dịch vụ giao hỏa tốc nội vùng trong 4-6 giờ cho các lô hàng gấp.",
      createdAt: daysAgo(60),
      updatedAt: daysAgo(10),
    },
    {
      name: "Bảng giá Tiêu chuẩn 2025 (Ngừng áp dụng)",
      serviceType: SERVICE_TYPES.STANDARD,
      basePrice: 30000,
      baseWeight: 1000,
      extraWeightPrice: 4000,
      baseDistance: 10,
      extraDistancePrice: 1000,
      categorySurcharges: [],
      isActive: false,
      description: "Bảng giá cũ đã ngừng áp dụng sau đợt điều chỉnh nhiên liệu.",
      createdAt: daysAgo(240),
      updatedAt: daysAgo(90),
    },
  ]);

  const shippingRates = {
    standard: shippingRateDocs[0],
    express: shippingRateDocs[1],
    sameDay: shippingRateDocs[2],
    legacy: shippingRateDocs[3],
    all: shippingRateDocs,
  };

  // 4. Vehicle Types (maxWeight in kg, maxVolume in cm³)
  const vehicleTypeDocs = await VehicleType.insertMany([
    {
      name: "Xe tải nhẹ 1.5 tấn",
      description: "Linh hoạt giao nhận nội đô, vào được khung giờ cấm xe tải lớn",
      maxWeight: 1500,
      maxVolume: 8_000_000, // 8 m³
      createdAt: daysAgo(120),
      updatedAt: daysAgo(30),
    },
    {
      name: "Xe tải trung 3.5 tấn",
      description: "Phù hợp gom hàng B2B khu công nghiệp và giao hàng liên quận",
      maxWeight: 3500,
      maxVolume: 18_000_000, // 18 m³
      createdAt: daysAgo(120),
      updatedAt: daysAgo(30),
    },
    {
      name: "Xe tải nặng 8 tấn",
      description: "Chuyên vận tải tuyến đường dài trung chuyển giữa các kho vùng",
      maxWeight: 8000,
      maxVolume: 42_000_000, // 42 m³
      createdAt: daysAgo(120),
      updatedAt: daysAgo(30),
    },
    {
      name: "Xe đầu kéo Container 15 tấn",
      description: "Tuyến trục Bắc - Trung - Nam khối lượng lớn, hàng công nghiệp",
      maxWeight: 15000,
      maxVolume: 68_000_000, // 68 m³
      createdAt: daysAgo(120),
      updatedAt: daysAgo(30),
    },
  ]);

  const vehicleTypes = {
    light: vehicleTypeDocs[0],
    medium: vehicleTypeDocs[1],
    heavy: vehicleTypeDocs[2],
    container: vehicleTypeDocs[3],
    all: vehicleTypeDocs,
  };

  // 5. Vehicles (9 vehicles: available, in_use, maintenance, retired + upcoming expiry alerts)
  const vehicleDocs = await Vehicle.insertMany([
    {
      plateNumber: "51C-824.19",
      vehicleTypeId: vehicleTypes.light._id,
      brand: "Isuzu",
      model: "QKR 270",
      yearManufactured: 2023,
      capacityWeight: 1500,
      capacityVolume: 8_000_000,
      registrationExpiryDate: daysFromNow(185),
      insuranceExpiryDate: daysFromNow(140),
      currentOdometer: 38420,
      status: VEHICLE_STATUSES.IN_USE,
      createdAt: daysAgo(110),
    },
    {
      plateNumber: "51D-419.82",
      vehicleTypeId: vehicleTypes.medium._id,
      brand: "Hino",
      model: "XZX 300 Series",
      yearManufactured: 2022,
      capacityWeight: 3500,
      capacityVolume: 18_000_000,
      // Alert: registration expiring soon (8 days)
      registrationExpiryDate: daysFromNow(8),
      insuranceExpiryDate: daysFromNow(95),
      currentOdometer: 64150,
      status: VEHICLE_STATUSES.IN_USE,
      createdAt: daysAgo(110),
    },
    {
      plateNumber: "51C-905.64",
      vehicleTypeId: vehicleTypes.heavy._id,
      brand: "Hyundai",
      model: "Mighty EX8 GTL",
      yearManufactured: 2024,
      capacityWeight: 8000,
      capacityVolume: 42_000_000,
      registrationExpiryDate: daysFromNow(260),
      insuranceExpiryDate: daysFromNow(210),
      currentOdometer: 52300,
      status: VEHICLE_STATUSES.IN_USE,
      createdAt: daysAgo(105),
    },
    {
      plateNumber: "51R-118.45",
      vehicleTypeId: vehicleTypes.container._id,
      brand: "Hino",
      model: "700 Series Tractor",
      yearManufactured: 2021,
      capacityWeight: 15000,
      capacityVolume: 68_000_000,
      registrationExpiryDate: daysFromNow(120),
      // Alert: insurance expiring soon (5 days)
      insuranceExpiryDate: daysFromNow(5),
      currentOdometer: 148900,
      status: VEHICLE_STATUSES.AVAILABLE,
      createdAt: daysAgo(100),
    },
    {
      plateNumber: "43C-276.38",
      vehicleTypeId: vehicleTypes.light._id,
      brand: "Thaco",
      model: "Kia K200",
      yearManufactured: 2023,
      capacityWeight: 1500,
      capacityVolume: 8_000_000,
      registrationExpiryDate: daysFromNow(160),
      insuranceExpiryDate: daysFromNow(175),
      currentOdometer: 29840,
      status: VEHICLE_STATUSES.IN_USE,
      createdAt: daysAgo(98),
    },
    {
      plateNumber: "43C-663.10",
      vehicleTypeId: vehicleTypes.medium._id,
      brand: "Isuzu",
      model: "NPR 400",
      yearManufactured: 2021,
      capacityWeight: 3500,
      capacityVolume: 18_000_000,
      registrationExpiryDate: daysFromNow(14), // Expiring in 14 days
      insuranceExpiryDate: daysFromNow(12), // Expiring in 12 days
      currentOdometer: 87600,
      status: VEHICLE_STATUSES.MAINTENANCE,
      createdAt: daysAgo(95),
    },
    {
      plateNumber: "29H-731.55",
      vehicleTypeId: vehicleTypes.light._id,
      brand: "Hyundai",
      model: "New Porter H150",
      yearManufactured: 2024,
      capacityWeight: 1500,
      capacityVolume: 8_000_000,
      registrationExpiryDate: daysFromNow(310),
      insuranceExpiryDate: daysFromNow(295),
      currentOdometer: 21450,
      status: VEHICLE_STATUSES.IN_USE,
      createdAt: daysAgo(92),
    },
    {
      plateNumber: "29C-509.77",
      vehicleTypeId: vehicleTypes.heavy._id,
      brand: "Fuso",
      model: "Canter TF8.5L",
      yearManufactured: 2022,
      capacityWeight: 8000,
      capacityVolume: 42_000_000,
      registrationExpiryDate: daysFromNow(190),
      insuranceExpiryDate: daysFromNow(130),
      currentOdometer: 94200,
      status: VEHICLE_STATUSES.AVAILABLE,
      createdAt: daysAgo(90),
    },
    {
      plateNumber: "29C-104.22",
      vehicleTypeId: vehicleTypes.medium._id,
      brand: "Thaco",
      model: "Ollin 500B",
      yearManufactured: 2018,
      capacityWeight: 3500,
      capacityVolume: 18_000_000,
      registrationExpiryDate: daysAgo(20),
      insuranceExpiryDate: daysAgo(15),
      currentOdometer: 231500,
      status: VEHICLE_STATUSES.RETIRED,
      createdAt: daysAgo(200),
    },
  ]);

  const vehicles = {
    hcmLight: vehicleDocs[0],
    hcmMedium: vehicleDocs[1],
    hcmHeavy: vehicleDocs[2],
    hcmContainer: vehicleDocs[3],
    dnLight: vehicleDocs[4],
    dnMaintenance: vehicleDocs[5],
    hnLight: vehicleDocs[6],
    hnHeavy: vehicleDocs[7],
    hnRetired: vehicleDocs[8],
    all: vehicleDocs,
  };

  return {
    warehouses,
    categories,
    shippingRates,
    vehicleTypes,
    vehicles,
  };
};
