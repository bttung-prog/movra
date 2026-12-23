import Invoice from "../../modules/invoice/invoice.js";
import Payment from "../../modules/payment/payment.js";
import WalletTransaction from "../../modules/walletTransaction/walletTransaction.js";
import CodSettlement from "../../modules/codSettlement/codSettlement.js";
import MaintenanceSchedule from "../../modules/maintenance/maintenance_schedule.js";
import MaintenanceLog from "../../modules/maintenance/maintenance_log.js";
import Notification from "../../modules/notification/notification.js";
import Customer from "../../modules/customer/customer.js";

import { INVOICE_STATUSES } from "../../constants/invoice/invoiceStatuses.js";
import { PAYMENT_STATUSES } from "../../constants/payment/paymentStatuses.js";
import {
  PAYMENT_METHODS,
  PAYER_TYPES,
} from "../../constants/payment/paymentMethods.js";
import { PAYMENT_PURPOSES } from "../../constants/payment/paymentPurposes.js";
import { PAYMENT_TERMS } from "../../constants/payment/paymentTerms.js";
import { DEFAULT_VAT_RATE } from "../../constants/pricing/vat.js";
import {
  WALLET_TRANSACTION_TYPES,
  WALLET_TRANSACTION_DIRECTIONS,
} from "../../constants/wallet/walletTransactionTypes.js";
import { WALLET_TRANSACTION_STATUSES } from "../../constants/wallet/walletTransactionStatuses.js";
import { SETTLEMENT_STATUSES } from "../../constants/codSettlement/settlementStatuses.js";
import { PAYOUT_METHODS } from "../../constants/codSettlement/payoutMethods.js";
import { ORDER_STATUSES } from "../../constants/order/orderStatuses.js";

import {
  buildPlaceholderUrl,
  buildVietQrUrl,
  daysAgo,
  daysFromNow,
  hoursAgo,
} from "../utils/seedHelpers.js";

const buildInvoiceAmounts = (orders, vatRate = DEFAULT_VAT_RATE) => {
  const items = orders.map((order) => ({
    description: `Cước vận chuyển đơn ${order.orderCode} (${order.senderAddress.split(",").pop().trim()} → ${order.recipientAddress.split(",").pop().trim()})`,
    quantity: 1,
    unitPrice: Math.round(order.shippingFeeBeforeDiscount || order.shippingFee),
    amount: Math.round(order.shippingFee),
  }));

  const subTotal = orders.reduce(
    (sum, o) => sum + Math.round(o.shippingFeeBeforeDiscount || o.shippingFee),
    0,
  );
  const discount = orders.reduce(
    (sum, o) => sum + Math.round(o.discountAmount || 0),
    0,
  );
  const netBeforeTax = Math.max(0, subTotal - discount);
  const tax = Math.round((netBeforeTax * vatRate) / 100);
  const totalAmount = netBeforeTax + tax;

  return { items, subTotal, discount, tax, totalAmount };
};

export const seedFinanceAndMaintenance = async ({
  warehouses,
  vehicles,
  users,
  drivers,
  customers,
  trips,
  orders,
}) => {
  const byCustomer = (customerDoc) =>
    orders.filter((o) => String(o.customerId) === String(customerDoc._id));

  const usedInvoiceOrderIds = new Set();
  const claimOrders = (list) => {
    const picked = list.filter((o) => !usedInvoiceOrderIds.has(String(o._id)));
    picked.forEach((o) => usedInvoiceOrderIds.add(String(o._id)));
    return picked;
  };

  // =========================================================================
  // 1. INVOICES (paid, overdue, partially_paid, issued, draft, cancelled)
  // =========================================================================
  const techOrders = byCustomer(customers.tech);
  const pharmaOrders = byCustomer(customers.pharma);
  const coffeeOrders = byCustomer(customers.coffee);
  const mechOrders = byCustomer(customers.mech);
  const fashionOrders = byCustomer(customers.fashion);
  const homeOrders = byCustomer(customers.home);

  const techPaidOrders = claimOrders(
    techOrders.filter(
      (o) => o.status === ORDER_STATUSES.DELIVERED && o.shippingFeePaid,
    ),
  );
  const techPartialOrders = claimOrders(
    techOrders
      .filter(
        (o) => o.status === ORDER_STATUSES.DELIVERED && !o.shippingFeePaid,
      )
      .slice(0, 2),
  );
  const techDraftOrders = claimOrders(
    techOrders
      .filter(
        (o) => o.status === ORDER_STATUSES.DELIVERED && !o.shippingFeePaid,
      )
      .slice(0, 1),
  );

  const pharmaPaidOrders = claimOrders(
    pharmaOrders.filter(
      (o) => o.status === ORDER_STATUSES.DELIVERED && o.shippingFeePaid,
    ),
  );
  const pharmaIssuedOrders = claimOrders(
    pharmaOrders
      .filter(
        (o) => o.status === ORDER_STATUSES.DELIVERED && !o.shippingFeePaid,
      )
      .slice(0, 2),
  );

  const coffeeIssuedOrders = claimOrders(
    coffeeOrders.filter(
      (o) => o.status === ORDER_STATUSES.DELIVERED && !o.shippingFeePaid,
    ),
  );

  const mechOverdueOrders = claimOrders(
    mechOrders
      .filter(
        (o) => o.status === ORDER_STATUSES.DELIVERED && !o.shippingFeePaid,
      )
      .slice(0, 2),
  );
  const mechDraftOrders = claimOrders(
    mechOrders.filter(
      (o) => o.status === ORDER_STATUSES.DELIVERED && !o.shippingFeePaid,
    ),
  );

  const makeInvoiceDoc = ({
    code,
    customer,
    invOrders,
    status,
    issueDate,
    dueDate,
    paidAmount = 0,
    pendingAmount = 0,
    notes = "",
  }) => {
    const calc = buildInvoiceAmounts(invOrders, DEFAULT_VAT_RATE);
    const safePaid = Math.min(paidAmount, calc.totalAmount);
    const remainingAmount = Math.max(0, calc.totalAmount - safePaid);
    return {
      invoiceCode: code,
      customerId: customer._id,
      orderIds: invOrders.map((o) => o._id),
      billingPeriod: {
        fromDate: daysAgo(14),
        toDate: issueDate,
      },
      companyName: customer.companyName,
      taxCode: customer.taxCode,
      companyAddress: customer.companyAddress,
      items: calc.items,
      subTotal: calc.subTotal,
      tax: calc.tax,
      vatRate: DEFAULT_VAT_RATE,
      discount: calc.discount,
      totalAmount: calc.totalAmount,
      paidAmount: safePaid,
      remainingAmount,
      pendingAmount,
      status,
      paymentTerms: customer.defaultPaymentTerms,
      issueDate,
      dueDate,
      issuedBy: users.accountant._id,
      notes,
      createdAt: issueDate,
      updatedAt: issueDate,
    };
  };

  const techPaidCalc = buildInvoiceAmounts(techPaidOrders);
  const pharmaPaidCalc = buildInvoiceAmounts(pharmaPaidOrders);
  const techPartialCalc = buildInvoiceAmounts(techPartialOrders);
  const techPartialPaidAmt =
    Math.round((techPartialCalc.totalAmount * 0.5) / 1000) * 1000;
  const techPartialPendingAmt =
    techPartialCalc.totalAmount - techPartialPaidAmt;

  const invoicePayloads = [
    makeInvoiceDoc({
      code: "INV20260001",
      customer: customers.tech,
      invOrders: techPaidOrders,
      status: INVOICE_STATUSES.PAID,
      issueDate: daysAgo(11),
      dueDate: daysFromNow(19),
      paidAmount: techPaidCalc.totalAmount,
      notes: "Hóa đơn kỳ đầu tháng - đã thanh toán đầy đủ qua chuyển khoản",
    }),
    makeInvoiceDoc({
      code: "INV20260002",
      customer: customers.pharma,
      invOrders: pharmaPaidOrders,
      status: INVOICE_STATUSES.PAID,
      issueDate: daysAgo(8),
      dueDate: daysFromNow(22),
      paidAmount: pharmaPaidCalc.totalAmount,
      notes: "Hóa đơn vận chuyển dược phẩm đã tất toán",
    }),
    makeInvoiceDoc({
      code: "INV20260003",
      customer: customers.mech,
      invOrders: mechOverdueOrders,
      status: INVOICE_STATUSES.OVERDUE,
      issueDate: daysAgo(19),
      dueDate: daysAgo(4), // Overdue 4 days!
      paidAmount: 0,
      notes: "Quá hạn thanh toán Net-15 — đã gửi nhắc nợ lần 2",
    }),
    makeInvoiceDoc({
      code: "INV20260004",
      customer: customers.tech,
      invOrders: techPartialOrders,
      status: INVOICE_STATUSES.PARTIALLY_PAID,
      issueDate: daysAgo(4),
      dueDate: daysFromNow(26),
      paidAmount: techPartialPaidAmt,
      pendingAmount: techPartialPendingAmt, // Pending VietQR payment waiting verification!
      notes: "Đã thanh toán đợt 1 (50%), phần còn lại đang chờ kế toán duyệt VietQR",
    }),
    makeInvoiceDoc({
      code: "INV20260005",
      customer: customers.coffee,
      invOrders: coffeeIssuedOrders,
      status: INVOICE_STATUSES.ISSUED,
      issueDate: daysAgo(2),
      dueDate: daysFromNow(13),
      paidAmount: 0,
      notes: "Hóa đơn tổng hợp đơn giao khu vực Đà Nẵng - Hà Nội",
    }),
    makeInvoiceDoc({
      code: "INV20260006",
      customer: customers.pharma,
      invOrders: pharmaIssuedOrders,
      status: INVOICE_STATUSES.ISSUED,
      issueDate: daysAgo(1),
      dueDate: daysFromNow(29),
      paidAmount: 0,
      notes: "Hóa đơn công nợ Net-30 đợt mới phát hành",
    }),
    makeInvoiceDoc({
      code: "INV20260007",
      customer: customers.tech,
      invOrders: techDraftOrders.length ? techDraftOrders : mechDraftOrders,
      status: INVOICE_STATUSES.DRAFT,
      issueDate: daysAgo(0, -1),
      dueDate: daysFromNow(30),
      paidAmount: 0,
      notes: "Bản nháp chờ đối chiếu bảng kê chi tiết trước khi phát hành",
    }),
    {
      invoiceCode: "INV20260008",
      customerId: customers.coffee._id,
      orderIds: [],
      billingPeriod: { fromDate: daysAgo(20), toDate: daysAgo(15) },
      companyName: customers.coffee.companyName,
      taxCode: customers.coffee.taxCode,
      companyAddress: customers.coffee.companyAddress,
      items: [
        {
          description: "Hóa đơn gộp thử nghiệm (đã hủy do sai kỳ đối chiếu)",
          quantity: 1,
          unitPrice: 450_000,
          amount: 450_000,
        },
      ],
      subTotal: 450_000,
      tax: 45_000,
      vatRate: DEFAULT_VAT_RATE,
      discount: 0,
      totalAmount: 495_000,
      paidAmount: 0,
      remainingAmount: 495_000,
      pendingAmount: 0,
      status: INVOICE_STATUSES.CANCELLED,
      paymentTerms: PAYMENT_TERMS.NET_15,
      issueDate: daysAgo(15),
      dueDate: daysAgo(1),
      issuedBy: users.accountant._id,
      notes: "Hủy do tạo nhầm kỳ cước",
      createdAt: daysAgo(15),
      updatedAt: daysAgo(14),
    },
  ];

  const insertedInvoices = await Invoice.insertMany(invoicePayloads);
  const [
    invTechPaid,
    invPharmaPaid,
    invMechOverdue,
    invTechPartial,
    invCoffeeIssued,
    invPharmaIssued,
    invDraft,
  ] = insertedInvoices;

  // =========================================================================
  // 2. PAYMENTS (Wallet top-ups, Invoice payments, Pending VietQR, COD Remittances, Refund)
  // =========================================================================
  let paymentSeq = 1;
  const nextPayCode = () => `PAY2026${String(paymentSeq++).padStart(4, "0")}`;

  const paymentPayloads = [];

  // 2a. Wallet top-up payments for all 6 customers (so every wallet has real history!)
  const topUpSpecs = [
    {
      customer: customers.tech,
      amount: 6_000_000,
      day: 14,
      ref: "FT26010001TECH",
    },
    {
      customer: customers.fashion,
      amount: 10_000_000,
      day: 14,
      ref: "FT26010002FASH",
    },
    {
      customer: customers.coffee,
      amount: 4_000_000,
      day: 13,
      ref: "FT26010003COFF",
    },
    {
      customer: customers.pharma,
      amount: 12_000_000,
      day: 13,
      ref: "FT26010004PHAR",
    },
    {
      customer: customers.home,
      amount: 8_000_000,
      day: 12,
      ref: "FT26010005HOME",
    },
    {
      customer: customers.mech,
      amount: 2_500_000,
      day: 12,
      ref: "FT26010006MECH",
    },
  ];

  const topUpPaymentIndexes = [];
  topUpSpecs.forEach((spec) => {
    const code = nextPayCode();
    topUpPaymentIndexes.push(paymentPayloads.length);
    paymentPayloads.push({
      paymentCode: code,
      customerId: spec.customer._id,
      payerType: PAYER_TYPES.CUSTOMER,
      purpose: PAYMENT_PURPOSES.WALLET_TOP_UP,
      paymentDate: daysAgo(spec.day, -1),
      paymentAmount: spec.amount,
      paymentMethod: PAYMENT_METHODS.BANK,
      qrCodeUrl: buildVietQrUrl(spec.amount, code),
      paymentStatus: PAYMENT_STATUSES.COMPLETED,
      transactionReference: spec.ref,
      handledBy: users.accountant._id,
      proofUrl: buildPlaceholderUrl(`UNC NAP VI ${code}`, "dbeafe", "1e3a8a"),
      notes: `Nạp tiền vào ví doanh nghiệp ${spec.customer.companyName}`,
      createdAt: daysAgo(spec.day, -1),
      updatedAt: daysAgo(spec.day, 0),
    });
  });

  // 2b. Completed invoice bank payments
  const invPaidCode1 = nextPayCode();
  paymentPayloads.push({
    paymentCode: invPaidCode1,
    invoiceId: invTechPaid._id,
    customerId: customers.tech._id,
    payerType: PAYER_TYPES.CUSTOMER,
    purpose: PAYMENT_PURPOSES.STANDARD,
    paymentDate: daysAgo(10),
    paymentAmount: invTechPaid.totalAmount,
    paymentMethod: PAYMENT_METHODS.BANK,
    qrCodeUrl: buildVietQrUrl(invTechPaid.totalAmount, invPaidCode1),
    paymentStatus: PAYMENT_STATUSES.COMPLETED,
    transactionReference: "VCB-2026-INV0001",
    handledBy: users.accountant._id,
    proofUrl: buildPlaceholderUrl(`UNC ${invTechPaid.invoiceCode}`, "dcfce7", "166534"),
    notes: `Thanh toán đủ hóa đơn ${invTechPaid.invoiceCode}`,
    createdAt: daysAgo(10),
    updatedAt: daysAgo(10),
  });

  const invPaidCode2 = nextPayCode();
  paymentPayloads.push({
    paymentCode: invPaidCode2,
    invoiceId: invPharmaPaid._id,
    customerId: customers.pharma._id,
    payerType: PAYER_TYPES.CUSTOMER,
    purpose: PAYMENT_PURPOSES.STANDARD,
    paymentDate: daysAgo(7),
    paymentAmount: invPharmaPaid.totalAmount,
    paymentMethod: PAYMENT_METHODS.BANK,
    qrCodeUrl: buildVietQrUrl(invPharmaPaid.totalAmount, invPaidCode2),
    paymentStatus: PAYMENT_STATUSES.COMPLETED,
    transactionReference: "TCB-2026-INV0002",
    handledBy: users.accountant._id,
    proofUrl: buildPlaceholderUrl(`UNC ${invPharmaPaid.invoiceCode}`, "dcfce7", "166534"),
    notes: `Thanh toán đủ hóa đơn ${invPharmaPaid.invoiceCode}`,
    createdAt: daysAgo(7),
    updatedAt: daysAgo(7),
  });

  // 2c. Partial payment + PENDING VietQR payment on partially_paid invoice
  const invPartDoneCode = nextPayCode();
  paymentPayloads.push({
    paymentCode: invPartDoneCode,
    invoiceId: invTechPartial._id,
    customerId: customers.tech._id,
    payerType: PAYER_TYPES.CUSTOMER,
    purpose: PAYMENT_PURPOSES.STANDARD,
    paymentDate: daysAgo(3),
    paymentAmount: invTechPartial.paidAmount,
    paymentMethod: PAYMENT_METHODS.BANK,
    qrCodeUrl: buildVietQrUrl(invTechPartial.paidAmount, invPartDoneCode),
    paymentStatus: PAYMENT_STATUSES.COMPLETED,
    transactionReference: "MB-2026-INV0004-P1",
    handledBy: users.accountant._id,
    proofUrl: buildPlaceholderUrl(`UNC DOT 1 ${invTechPartial.invoiceCode}`, "dcfce7", "166534"),
    notes: `Thanh toán đợt 1 (50%) cho hóa đơn ${invTechPartial.invoiceCode}`,
    createdAt: daysAgo(3),
    updatedAt: daysAgo(3),
  });

  const invPartPendingCode = nextPayCode();
  const pendingInvoicePaymentIdx = paymentPayloads.length;
  paymentPayloads.push({
    paymentCode: invPartPendingCode,
    invoiceId: invTechPartial._id,
    customerId: customers.tech._id,
    payerType: PAYER_TYPES.CUSTOMER,
    purpose: PAYMENT_PURPOSES.STANDARD,
    paymentDate: hoursAgo(3),
    paymentAmount: invTechPartial.pendingAmount,
    paymentMethod: PAYMENT_METHODS.BANK,
    qrCodeUrl: buildVietQrUrl(invTechPartial.pendingAmount, invPartPendingCode),
    paymentStatus: PAYMENT_STATUSES.PENDING,
    invoiceAmountReserved: true,
    transactionReference: "MB-2026-INV0004-P2",
    handledBy: null,
    proofUrl: buildPlaceholderUrl(`UNC CHO DUYET ${invPartPendingCode}`, "fef3c7", "92400e"),
    notes: "Khách vừa chuyển khoản VietQR phần còn lại — chờ kế toán xác nhận",
    createdAt: hoursAgo(3),
    updatedAt: hoursAgo(3),
  });

  // 2d. Pending VietQR payment for newly created prepaid order (Home customer)
  const pendingPrepaidOrder =
    homeOrders.find((o) => o.status === ORDER_STATUSES.CREATED) ||
    fashionOrders.find((o) => !o.shippingFeePaid);
  if (pendingPrepaidOrder) {
    const code = nextPayCode();
    paymentPayloads.push({
      paymentCode: code,
      orderId: pendingPrepaidOrder._id,
      customerId: pendingPrepaidOrder.customerId,
      payerType: PAYER_TYPES.CUSTOMER,
      purpose: PAYMENT_PURPOSES.STANDARD,
      paymentDate: hoursAgo(1.5),
      paymentAmount: Math.round(pendingPrepaidOrder.shippingFee),
      paymentMethod: PAYMENT_METHODS.BANK,
      qrCodeUrl: buildVietQrUrl(pendingPrepaidOrder.shippingFee, code),
      paymentStatus: PAYMENT_STATUSES.PENDING,
      transactionReference: `VQR-${pendingPrepaidOrder.orderCode}`,
      handledBy: null,
      proofUrl: null,
      notes: `Thanh toán VietQR cho đơn ${pendingPrepaidOrder.orderCode} - đang chờ đối soát`,
      createdAt: hoursAgo(1.5),
      updatedAt: hoursAgo(1.5),
    });
  }

  // 2e. Wallet payments for prepaid paid orders
  const walletPaidOrders = orders.filter(
    (o) =>
      o.shippingFeePaid && o.paymentMethod === PAYMENT_METHODS.WALLET_BALANCE,
  );
  const walletOrderPayMap = new Map();
  walletPaidOrders.forEach((order) => {
    const code = nextPayCode();
    walletOrderPayMap.set(String(order._id), paymentPayloads.length);
    paymentPayloads.push({
      paymentCode: code,
      orderId: order._id,
      customerId: order.customerId,
      payerType: PAYER_TYPES.CUSTOMER,
      purpose: PAYMENT_PURPOSES.STANDARD,
      paymentDate: order.paymentTime || order.createdAt,
      paymentAmount: Math.round(order.shippingFee),
      paymentMethod: PAYMENT_METHODS.WALLET_BALANCE,
      paymentStatus: PAYMENT_STATUSES.COMPLETED,
      transactionReference: `WAL-${order.orderCode}`,
      handledBy: null,
      notes: `Trừ ví tự động khi tạo đơn ${order.orderCode}`,
      createdAt: order.createdAt,
      updatedAt: order.createdAt,
    });
  });

  // 2f. Refunded payment for cancelled prepaid fashion order
  const cancelledFashionOrder = fashionOrders.find(
    (o) => o.status === ORDER_STATUSES.CANCELLED,
  );
  let refundedPaymentIdx = null;
  if (cancelledFashionOrder) {
    const code = nextPayCode();
    const amt = Math.round(cancelledFashionOrder.shippingFee);
    const refundAt = new Date(
      cancelledFashionOrder.createdAt.getTime() + 60 * 60 * 1000,
    );
    refundedPaymentIdx = paymentPayloads.length;
    paymentPayloads.push({
      paymentCode: code,
      orderId: cancelledFashionOrder._id,
      customerId: cancelledFashionOrder.customerId,
      payerType: PAYER_TYPES.CUSTOMER,
      purpose: PAYMENT_PURPOSES.STANDARD,
      paymentDate: cancelledFashionOrder.createdAt,
      paymentAmount: amt,
      refundedAmount: amt,
      refundHistory: [
        {
          amount: amt,
          reason: "Hoàn 100% phí vận chuyển do khách hủy đơn trước khi lấy hàng",
          refundedAt: refundAt,
          refundedBy: users.accountant._id,
        },
      ],
      paymentMethod: PAYMENT_METHODS.WALLET_BALANCE,
      paymentStatus: PAYMENT_STATUSES.REFUNDED,
      handledBy: users.accountant._id,
      notes: `Đã hoàn tiền đơn hủy ${cancelledFashionOrder.orderCode}`,
      refundDetails: {
        amount: amt,
        refundReason: "Khách hủy đơn trước khi lấy hàng",
        refundedAt: refundAt,
        refundedBy: users.accountant._id,
      },
      createdAt: cancelledFashionOrder.createdAt,
      updatedAt: refundAt,
    });
  }

  // 2g. Driver COD Remittance Payments (grouped by trip for remitted COD orders)
  const remittedCodOrders = orders.filter(
    (o) => o.codCollected && o.codRemittedAmount > 0 && o.tripId,
  );
  const codOrdersByTrip = new Map();
  remittedCodOrders.forEach((order) => {
    const key = String(order.tripId);
    const arr = codOrdersByTrip.get(key) || [];
    arr.push(order);
    codOrdersByTrip.set(key, arr);
  });

  codOrdersByTrip.forEach((tripOrders, tripId) => {
    const trip = trips.all.find((t) => String(t._id) === tripId);
    const code = nextPayCode();
    const totalRemit = tripOrders.reduce(
      (sum, o) => sum + o.codRemittedAmount,
      0,
    );
    const remitDate = trip?.actualEnd
      ? new Date(trip.actualEnd.getTime() + 2 * 3600 * 1000)
      : daysAgo(2);

    paymentPayloads.push({
      paymentCode: code,
      tripId: trip?._id || null,
      driverId: trip?.driverId || drivers.d1._id,
      payerType: PAYER_TYPES.DRIVER,
      purpose: PAYMENT_PURPOSES.STANDARD,
      paymentDate: remitDate,
      paymentAmount: totalRemit,
      discrepancyAmount: 0,
      codOrders: tripOrders.map((o) => ({
        orderId: o._id,
        expectedCod: o.codAmount,
        collectedAmount: o.codCollectedAmount,
        remittedAmount: o.codRemittedAmount,
        shortfallAmount: 0,
      })),
      paymentMethod: PAYMENT_METHODS.CASH,
      paymentStatus: PAYMENT_STATUSES.COMPLETED,
      transactionReference: `COD-${trip?.tripCode || code}`,
      handledBy: users.accountant._id,
      proofUrl: buildPlaceholderUrl(
        `PHIEU THU COD ${trip?.tripCode || code}`,
        "ede9fe",
        "5b21b6",
      ),
      notes: `Tài xế nộp tiền thu hộ COD chuyến ${trip?.tripCode || ""}`,
      createdAt: remitDate,
      updatedAt: remitDate,
    });
  });

  const insertedPayments = await Payment.insertMany(paymentPayloads);

  // =========================================================================
  // 3. COD SETTLEMENTS (completed, confirmed, draft)
  // =========================================================================
  let settlementSeq = 1;
  const nextSetCode = () => `SET2026${String(settlementSeq++).padStart(4, "0")}`;

  const bankProfiles = {
    [String(customers.fashion._id)]: {
      bankName: "Vietcombank",
      accountNumber: "0071001289456",
      accountHolder: "CONG TY CP THOI TRANG AN NHIEN",
    },
    [String(customers.coffee._id)]: {
      bankName: "Techcombank",
      accountNumber: "19036281940011",
      accountHolder: "CONG TY TNHH CA PHE CAO NGUYEN",
    },
    [String(customers.home._id)]: {
      bankName: "ACB",
      accountNumber: "8819204567",
      accountHolder: "CONG TY TNHH HOA PHAT HOME",
    },
    [String(customers.tech._id)]: {
      bankName: "MB Bank",
      accountNumber: "0903000001888",
      accountHolder: "CONG TY TNHH DIEN TU SAI GON TECH",
    },
  };

  const settlementPayloads = [];
  remittedCodOrders.forEach((order, idx) => {
    const code = nextSetCode();
    const isCompleted = Boolean(order.codSettled);
    const status = isCompleted
      ? SETTLEMENT_STATUSES.COMPLETED
      : idx % 2 === 0
        ? SETTLEMENT_STATUSES.CONFIRMED
        : SETTLEMENT_STATUSES.DRAFT;

    const payoutMethod =
      isCompleted && idx === 1
        ? PAYOUT_METHODS.BANK_TRANSFER
        : PAYOUT_METHODS.WALLET;

    const createdAt = new Date(
      (order.deliveredAt || order.createdAt).getTime() + 6 * 3600 * 1000,
    );

    settlementPayloads.push({
      settlementCode: code,
      orderId: order._id,
      customerId: order.customerId,
      warehouseId: order.warehouseId,
      codAmount: order.codAmount,
      netPayoutAmount: order.codRemittedAmount,
      payoutMethod,
      bankDetails:
        payoutMethod === PAYOUT_METHODS.BANK_TRANSFER
          ? bankProfiles[String(order.customerId)] || {
              bankName: "Vietcombank",
              accountNumber: "0011002233445",
              accountHolder: "KHACH HANG DOANH NGHIEP MOVRA",
            }
          : { bankName: null, accountNumber: null, accountHolder: null },
      bankTransferReference:
        payoutMethod === PAYOUT_METHODS.BANK_TRANSFER && isCompleted
          ? `FT-COD-${order.orderCode}`
          : null,
      status,
      handledBy: users.accountant._id,
      settledAt: isCompleted
        ? new Date(createdAt.getTime() + 4 * 3600 * 1000)
        : null,
      notes: isCompleted
        ? `Đã hoàn tất đối soát và chi trả COD đơn ${order.orderCode}`
        : status === SETTLEMENT_STATUSES.CONFIRMED
          ? `Đã xác nhận số liệu COD đơn ${order.orderCode}, chờ giải ngân`
          : `Bản nháp đối soát COD đơn ${order.orderCode}`,
      createdAt,
      updatedAt: createdAt,
    });
  });

  const insertedSettlements = await CodSettlement.insertMany(settlementPayloads);

  // =========================================================================
  // 4. WALLET TRANSACTIONS (Strict running balanceBefore / balanceAfter -> sync Customer.walletBalance)
  // =========================================================================
  let wtrxSeq = 1;
  const nextWtrxCode = () => `WTRX2026${String(wtrxSeq++).padStart(4, "0")}`;

  // Collect wallet events per customer sorted chronologically
  const eventsByCustomer = new Map();
  const pushEvent = (customerId, event) => {
    const key = String(customerId);
    const list = eventsByCustomer.get(key) || [];
    list.push(event);
    eventsByCustomer.set(key, list);
  };

  // Top-ups
  topUpSpecs.forEach((spec, idx) => {
    const payDoc = insertedPayments[topUpPaymentIndexes[idx]];
    pushEvent(spec.customer._id, {
      at: payDoc.paymentDate,
      type: WALLET_TRANSACTION_TYPES.TOP_UP,
      direction: WALLET_TRANSACTION_DIRECTIONS.CREDIT,
      amount: spec.amount,
      paymentId: payDoc._id,
      handledBy: users.accountant._id,
      notes: `Nạp tiền vào ví qua chuyển khoản (${spec.ref})`,
    });
  });

  // Wallet order payments
  walletPaidOrders.forEach((order) => {
    const payIdx = walletOrderPayMap.get(String(order._id));
    const payDoc = insertedPayments[payIdx];
    pushEvent(order.customerId, {
      at: order.createdAt,
      type: WALLET_TRANSACTION_TYPES.PAYMENT,
      direction: WALLET_TRANSACTION_DIRECTIONS.DEBIT,
      amount: Math.round(order.shippingFee),
      paymentId: payDoc?._id || null,
      orderId: order._id,
      notes: `Thanh toán cước vận chuyển đơn ${order.orderCode}`,
    });
  });

  // Cancelled order debit + refund pair
  if (cancelledFashionOrder && refundedPaymentIdx !== null) {
    const payDoc = insertedPayments[refundedPaymentIdx];
    const amt = Math.round(cancelledFashionOrder.shippingFee);
    pushEvent(cancelledFashionOrder.customerId, {
      at: cancelledFashionOrder.createdAt,
      type: WALLET_TRANSACTION_TYPES.PAYMENT,
      direction: WALLET_TRANSACTION_DIRECTIONS.DEBIT,
      amount: amt,
      paymentId: payDoc._id,
      orderId: cancelledFashionOrder._id,
      notes: `Thanh toán cước đơn ${cancelledFashionOrder.orderCode}`,
    });
    pushEvent(cancelledFashionOrder.customerId, {
      at: new Date(cancelledFashionOrder.createdAt.getTime() + 60 * 60 * 1000),
      type: WALLET_TRANSACTION_TYPES.REFUND,
      direction: WALLET_TRANSACTION_DIRECTIONS.CREDIT,
      amount: amt,
      paymentId: payDoc._id,
      orderId: cancelledFashionOrder._id,
      handledBy: users.accountant._id,
      notes: `Hoàn cước đơn hủy ${cancelledFashionOrder.orderCode}`,
    });
  }

  // Completed wallet COD payouts
  insertedSettlements
    .filter(
      (s) =>
        s.status === SETTLEMENT_STATUSES.COMPLETED &&
        s.payoutMethod === PAYOUT_METHODS.WALLET,
    )
    .forEach((settlement) => {
      pushEvent(settlement.customerId, {
        at: settlement.settledAt || settlement.createdAt,
        type: WALLET_TRANSACTION_TYPES.COD_PAYOUT,
        direction: WALLET_TRANSACTION_DIRECTIONS.CREDIT,
        amount: settlement.netPayoutAmount,
        orderId: settlement.orderId,
        settlementId: settlement._id,
        handledBy: users.accountant._id,
        notes: `Chi trả tiền thu hộ COD (${settlement.settlementCode}) vào ví`,
      });
    });

  // 1 manual bonus adjustment for Saigon Tech (shows adjustmentDirection & reason in UI)
  pushEvent(customers.tech._id, {
    at: daysAgo(5),
    type: WALLET_TRANSACTION_TYPES.ADJUSTMENT,
    direction: WALLET_TRANSACTION_DIRECTIONS.CREDIT,
    adjustmentDirection: "credit",
    reason: "Thưởng doanh số quý cho khách hàng doanh nghiệp thân thiết",
    amount: 500_000,
    handledBy: users.accountant._id,
    notes: "Điều chỉnh cộng thưởng hợp đồng Q4",
  });

  const walletTransactionDocs = [];
  const finalWalletBalances = new Map();

  for (const customer of customers.all) {
    const key = String(customer._id);
    const events = (eventsByCustomer.get(key) || []).sort(
      (a, b) => a.at.getTime() - b.at.getTime(),
    );
    let balance = 0;

    for (const ev of events) {
      const balanceBefore = balance;
      const balanceAfter =
        ev.direction === WALLET_TRANSACTION_DIRECTIONS.CREDIT
          ? balanceBefore + ev.amount
          : Math.max(0, balanceBefore - ev.amount);
      balance = balanceAfter;

      walletTransactionDocs.push({
        transactionCode: nextWtrxCode(),
        customerId: customer._id,
        type: ev.type,
        direction: ev.direction,
        adjustmentDirection: ev.adjustmentDirection || null,
        reason: ev.reason || null,
        handledBy: ev.handledBy || null,
        amount: ev.amount,
        balanceBefore,
        balanceAfter,
        paymentId: ev.paymentId || null,
        orderId: ev.orderId || null,
        settlementId: ev.settlementId || null,
        status: WALLET_TRANSACTION_STATUSES.SUCCESS,
        notes: ev.notes || "",
        createdAt: ev.at,
        updatedAt: ev.at,
      });
    }

    finalWalletBalances.set(key, balance);
  }

  await WalletTransaction.insertMany(walletTransactionDocs);

  // Sync Customer.walletBalance to exact ledger balance
  await Promise.all(
    Array.from(finalWalletBalances.entries()).map(([customerId, walletBalance]) =>
      Customer.updateOne({ _id: customerId }, { $set: { walletBalance } }),
    ),
  );

  // =========================================================================
  // 5. MAINTENANCE SCHEDULES & APPEND-ONLY MAINTENANCE LOGS
  // =========================================================================
  const scheduleDocs = await MaintenanceSchedule.insertMany([
    {
      vehicleId: vehicles.hcmLight._id,
      taskName: "Thay nhớt động cơ & lọc dầu định kỳ 10.000 km",
      frequencyMonths: 3,
      frequencyKm: 10000,
      lastServiceDate: daysAgo(75),
      lastServiceKm: 30000,
      nextDueDate: daysFromNow(15),
      nextDueKm: 40000,
      isActive: true,
      createdAt: daysAgo(100),
    },
    {
      vehicleId: vehicles.hcmMedium._id,
      taskName: "Bảo dưỡng hệ thống phanh & kiểm tra lốp",
      frequencyMonths: 4,
      frequencyKm: 15000,
      lastServiceDate: daysAgo(125),
      lastServiceKm: 49500,
      // Alert: OVERDUE by 5 days!
      nextDueDate: daysAgo(5),
      nextDueKm: 64000, // Also exceeded currentOdometer (64150)!
      isActive: true,
      createdAt: daysAgo(100),
    },
    {
      vehicleId: vehicles.hcmHeavy._id,
      taskName: "Bảo dưỡng tổng thể cấp 50.000 km",
      frequencyMonths: 6,
      frequencyKm: 20000,
      lastServiceDate: daysAgo(40),
      lastServiceKm: 45000,
      nextDueDate: daysFromNow(140),
      nextDueKm: 65000,
      isActive: true,
      createdAt: daysAgo(95),
    },
    {
      vehicleId: vehicles.hcmContainer._id,
      taskName: "Kiểm tra hệ thống khí nén & cầu sau đầu kéo",
      frequencyMonths: 3,
      frequencyKm: 15000,
      lastServiceDate: daysAgo(86),
      lastServiceKm: 134500,
      // Alert: DUE SOON (4 days / 600 km remaining!)
      nextDueDate: daysFromNow(4),
      nextDueKm: 149500,
      isActive: true,
      createdAt: daysAgo(95),
    },
    {
      vehicleId: vehicles.dnMaintenance._id,
      taskName: "Đại tu hộp số & thay bộ ly hợp",
      frequencyMonths: 12,
      frequencyKm: 40000,
      lastServiceDate: daysAgo(360),
      lastServiceKm: 48000,
      nextDueDate: daysFromNow(2),
      nextDueKm: 88000,
      isActive: true,
      createdAt: daysAgo(90),
    },
    {
      vehicleId: vehicles.hnHeavy._id,
      taskName: "Thay dầu cầu, dầu hộp số & cân chỉnh thước lái",
      frequencyMonths: 6,
      frequencyKm: 20000,
      lastServiceDate: daysAgo(50),
      lastServiceKm: 82000,
      nextDueDate: daysFromNow(130),
      nextDueKm: 102000,
      isActive: true,
      createdAt: daysAgo(85),
    },
  ]);

  const [
    schedHcmLight,
    schedHcmMedium,
    schedHcmHeavy,
    schedHcmContainer,
    schedDnMaint,
    schedHnHeavy,
  ] = scheduleDocs;

  // Insert root maintenance logs first, then chained follow-up logs via previousLogId (unique sparse!)
  const rootLogs = await MaintenanceLog.insertMany([
    {
      vehicleId: vehicles.hcmLight._id,
      scheduleId: schedHcmLight._id,
      type: "routine",
      description: "Thay nhớt 15W-40, lọc nhớt và lọc nhiên liệu mốc 30.000 km",
      cost: 2_350_000,
      startDate: daysAgo(75),
      endDate: daysAgo(75, 4),
      odometerReading: 30000,
      status: "completed",
      createdAt: daysAgo(75),
    },
    {
      vehicleId: vehicles.hcmHeavy._id,
      scheduleId: schedHcmHeavy._id,
      type: "routine",
      description: "Bảo dưỡng cấp 45.000 km, vệ sinh kim phun và thay lọc gió",
      cost: 5_800_000,
      startDate: daysAgo(40),
      endDate: daysAgo(39),
      odometerReading: 45000,
      status: "completed",
      createdAt: daysAgo(40),
    },
    {
      vehicleId: vehicles.dnMaintenance._id,
      scheduleId: schedDnMaint._id,
      type: "repair",
      description: "Đang thay lá côn, bàn ép và kiểm tra hộp số tại gara Hòa Khánh",
      cost: 11_400_000,
      startDate: daysAgo(1),
      odometerReading: 87600,
      status: "in_progress",
      createdAt: daysAgo(1),
    },
    {
      vehicleId: vehicles.hcmContainer._id,
      scheduleId: schedHcmContainer._id,
      type: "inspection",
      description: "Đặt lịch kiểm tra hệ thống phanh hơi & bình khí nén trước đăng kiểm",
      cost: 3_200_000,
      startDate: daysFromNow(3),
      odometerReading: 148900,
      status: "scheduled",
      createdAt: daysAgo(1),
    },
    {
      vehicleId: vehicles.hnHeavy._id,
      scheduleId: schedHnHeavy._id,
      type: "routine",
      description: "Thay dầu cầu, dầu hộp số và đảo lốp định kỳ",
      cost: 4_150_000,
      startDate: daysAgo(50),
      endDate: daysAgo(50, 5),
      odometerReading: 82000,
      status: "completed",
      createdAt: daysAgo(50),
    },
  ]);

  // Chained append-only update log (demonstrates previousLogId non-branching chain)
  const chainedLog = await MaintenanceLog.create({
    vehicleId: vehicles.hcmLight._id,
    scheduleId: schedHcmLight._id,
    previousLogId: rootLogs[0]._id,
    type: "inspection",
    description: "Kiểm tra bổ sung hệ thống đèn & ắc quy sau bảo dưỡng 30.000 km",
    cost: 650_000,
    startDate: daysAgo(30),
    endDate: daysAgo(30, 2),
    odometerReading: 34200,
    status: "completed",
    createdAt: daysAgo(30),
  });

  // =========================================================================
  // 6. NOTIFICATIONS (Unread & Read alerts across ALL 7 roles!)
  // =========================================================================
  const pendingPayDoc = insertedPayments[pendingInvoicePaymentIdx];
  const sampleLiveTrip = trips.tLiveHcmDel;
  const sampleCreatedOrder =
    orders.find((o) => o.status === ORDER_STATUSES.CREATED) || orders[0];
  const sampleFailedOrder =
    orders.find((o) => o.status === ORDER_STATUSES.FAILED) || orders[0];

  const notificationDocs = await Notification.insertMany([
    // Admin notifications
    {
      userId: users.admin._id,
      title: "Hóa đơn quá hạn thanh toán",
      message: `Hóa đơn ${invMechOverdue.invoiceCode} của ${customers.mech.companyName} đã quá hạn 4 ngày.`,
      type: "INVOICE",
      dedupeKey: `seed:admin:overdue:${invMechOverdue.invoiceCode}`,
      data: {
        invoiceId: invMechOverdue._id,
        invoiceCode: invMechOverdue.invoiceCode,
        totalAmount: invMechOverdue.totalAmount,
        remainingAmount: invMechOverdue.remainingAmount,
        dueDate: invMechOverdue.dueDate,
      },
      isRead: false,
      createdAt: hoursAgo(4),
    },
    {
      userId: users.admin._id,
      title: "Xe sắp hết hạn bảo hiểm bắt buộc",
      message: `Xe ${vehicles.hcmContainer.plateNumber} sẽ hết hạn bảo hiểm sau 5 ngày nữa.`,
      type: "VEHICLE",
      dedupeKey: `seed:admin:insurance:${vehicles.hcmContainer.plateNumber}`,
      data: {
        vehicleId: vehicles.hcmContainer._id,
        plateNumber: vehicles.hcmContainer.plateNumber,
        documentType: "insurance",
        expiryDate: vehicles.hcmContainer.insuranceExpiryDate,
        daysRemaining: 5,
      },
      isRead: false,
      createdAt: hoursAgo(6),
    },
    {
      userId: users.admin._id,
      title: "Báo cáo giao hàng thất bại",
      message: `Đơn ${sampleFailedOrder.orderCode} giao thất bại lần 2 — cần xử lý với khách hàng.`,
      type: "ORDER_UPDATE",
      dedupeKey: `seed:admin:failed:${sampleFailedOrder.orderCode}`,
      data: {
        orderId: sampleFailedOrder._id,
        orderCode: sampleFailedOrder.orderCode,
        status: ORDER_STATUSES.FAILED,
      },
      isRead: true,
      readAt: daysAgo(1),
      createdAt: daysAgo(2),
    },

    // Accountant notifications
    {
      userId: users.accountant._id,
      title: "Thanh toán VietQR mới cần duyệt",
      message: `${customers.tech.companyName} vừa gửi thanh toán ${pendingPayDoc.paymentCode} cho hóa đơn ${invTechPartial.invoiceCode}.`,
      type: "PAYMENT",
      dedupeKey: `seed:acc:pending:${pendingPayDoc.paymentCode}`,
      data: {
        paymentId: pendingPayDoc._id,
        paymentCode: pendingPayDoc.paymentCode,
        invoiceId: invTechPartial._id,
        invoiceCode: invTechPartial.invoiceCode,
        amount: pendingPayDoc.paymentAmount,
      },
      isRead: false,
      createdAt: hoursAgo(3),
    },
    {
      userId: users.accountant._id,
      title: "Cảnh báo công nợ quá hạn",
      message: `Hóa đơn ${invMechOverdue.invoiceCode} đã quá hạn thanh toán — số tiền còn lại ${invMechOverdue.remainingAmount.toLocaleString("vi-VN")} đ.`,
      type: "INVOICE",
      dedupeKey: `seed:acc:overdue:${invMechOverdue.invoiceCode}`,
      data: {
        invoiceId: invMechOverdue._id,
        invoiceCode: invMechOverdue.invoiceCode,
        remainingAmount: invMechOverdue.remainingAmount,
        dueDate: invMechOverdue.dueDate,
      },
      isRead: false,
      createdAt: hoursAgo(5),
    },
    {
      userId: users.accountant._id,
      title: "Có chứng từ đối soát COD mới",
      message: `Phiếu đối soát ${insertedSettlements[0]?.settlementCode || "SET20260001"} đã sẵn sàng kiểm duyệt.`,
      type: "COD",
      dedupeKey: `seed:acc:cod:1`,
      data: {
        settlementId: insertedSettlements[0]?._id,
        settlementCode: insertedSettlements[0]?.settlementCode,
      },
      isRead: true,
      readAt: daysAgo(1),
      createdAt: daysAgo(2),
    },

    // Fleet Manager notifications
    {
      userId: users.fleetManager._id,
      title: "Lịch bảo dưỡng đã quá hạn",
      message: `Xe ${vehicles.hcmMedium.plateNumber} đã vượt mốc bảo dưỡng hệ thống phanh (64.150 / 64.000 km).`,
      type: "MAINTENANCE",
      dedupeKey: `seed:fm:maint-overdue:${vehicles.hcmMedium.plateNumber}`,
      data: {
        vehicleId: vehicles.hcmMedium._id,
        scheduleId: schedHcmMedium._id,
        plateNumber: vehicles.hcmMedium.plateNumber,
        taskName: schedHcmMedium.taskName,
        dueKm: schedHcmMedium.nextDueKm,
        currentOdometer: vehicles.hcmMedium.currentOdometer,
      },
      isRead: false,
      createdAt: hoursAgo(2),
    },
    {
      userId: users.fleetManager._id,
      title: "Xe sắp hết hạn đăng kiểm",
      message: `Xe ${vehicles.hcmMedium.plateNumber} sẽ hết hạn đăng kiểm sau 8 ngày.`,
      type: "VEHICLE",
      dedupeKey: `seed:fm:reg-expiry:${vehicles.hcmMedium.plateNumber}`,
      data: {
        vehicleId: vehicles.hcmMedium._id,
        plateNumber: vehicles.hcmMedium.plateNumber,
        documentType: "registration",
        expiryDate: vehicles.hcmMedium.registrationExpiryDate,
        daysRemaining: 8,
      },
      isRead: false,
      createdAt: hoursAgo(7),
    },
    {
      userId: users.fleetManager._id,
      title: "Chuyến mới chờ phân công xe & tài xế",
      message: `Chuyến ${trips.tPendingDn.tripCode} tại Kho Đà Nẵng đang ở trạng thái chờ phân công đội xe.`,
      type: "TRIP_UPDATE",
      dedupeKey: `seed:fm:pending-trip:${trips.tPendingDn.tripCode}`,
      data: {
        tripId: trips.tPendingDn._id,
        tripCode: trips.tPendingDn.tripCode,
        warehouseId: warehouses.dn._id,
      },
      isRead: false,
      createdAt: hoursAgo(4),
    },

    // Dispatcher notifications
    {
      userId: users.dispatcherHcm._id,
      title: "Chuyến giao hàng đang vận hành",
      message: `Chuyến ${sampleLiveTrip.tripCode} đã xuất bãi và đang giao các đơn khu vực Quận 1.`,
      type: "TRIP_UPDATE",
      dedupeKey: `seed:disp-hcm:live:${sampleLiveTrip.tripCode}`,
      data: {
        tripId: sampleLiveTrip._id,
        tripCode: sampleLiveTrip.tripCode,
        status: sampleLiveTrip.status,
      },
      isRead: false,
      createdAt: hoursAgo(2),
    },
    {
      userId: users.dispatcherHn._id,
      title: "Đơn hàng mới cần điều phối",
      message: `Có đơn mới ${sampleCreatedOrder.orderCode} vừa tạo — cần xếp chuyến lấy hàng.`,
      type: "ORDER_UPDATE",
      dedupeKey: `seed:disp-hn:new:${sampleCreatedOrder.orderCode}`,
      data: {
        orderId: sampleCreatedOrder._id,
        orderCode: sampleCreatedOrder.orderCode,
        status: ORDER_STATUSES.CREATED,
      },
      isRead: false,
      createdAt: hoursAgo(1),
    },

    // Warehouse Staff notifications
    {
      userId: users.staffDn._id,
      title: "Cảnh báo kiện hàng hư hại trong kho",
      message: "Phát hiện kiện hàng tình trạng hư hại tại Khu Kiểm Tra D - Ô D3-01 cần theo dõi xử lý.",
      type: "WAREHOUSE",
      dedupeKey: "seed:staff-dn:damaged-inv",
      data: {
        warehouseId: warehouses.dn._id,
        condition: "damaged",
      },
      isRead: false,
      createdAt: hoursAgo(5),
    },
    {
      userId: users.staffHcm._id,
      title: "Chuẩn bị xuất kho chuyến chiều",
      message: `Chuyến ${trips.tPlanHcmPickup.tripCode} dự kiến khởi hành sau 5 giờ.`,
      type: "WAREHOUSE",
      dedupeKey: `seed:staff-hcm:plan:${trips.tPlanHcmPickup.tripCode}`,
      data: {
        tripId: trips.tPlanHcmPickup._id,
        tripCode: trips.tPlanHcmPickup.tripCode,
        warehouseId: warehouses.hcm._id,
      },
      isRead: true,
      readAt: hoursAgo(1),
      createdAt: hoursAgo(3),
    },

    // Driver notifications
    {
      userId: users.driver1._id,
      title: "Bạn được phân công chuyến giao hàng mới",
      message: `Chuyến ${sampleLiveTrip.tripCode} khu vực Quận 1 — vui lòng cập nhật POD sau khi giao.`,
      type: "TRIP_UPDATE",
      dedupeKey: `seed:driver1:trip:${sampleLiveTrip.tripCode}`,
      data: {
        tripId: sampleLiveTrip._id,
        tripCode: sampleLiveTrip.tripCode,
        driverId: drivers.d1._id,
      },
      isRead: false,
      createdAt: hoursAgo(3),
    },
    {
      userId: users.driver3._id,
      title: "Giấy phép lái xe sắp hết hạn",
      message: "Bằng lái hạng C của bạn sẽ hết hạn sau 18 ngày — vui lòng cập nhật gia hạn sớm.",
      type: "ACCOUNT",
      dedupeKey: "seed:driver3:license-expiry",
      data: {
        driverId: drivers.d3._id,
        daysRemaining: 18,
      },
      isRead: false,
      createdAt: daysAgo(1),
    },

    // Customer notifications
    {
      userId: users.customerTech._id,
      title: "Hóa đơn đã ghi nhận thanh toán đợt 1",
      message: `Movra đã xác nhận thanh toán đợt 1 cho hóa đơn ${invTechPartial.invoiceCode}. Đợt 2 đang chờ kiểm duyệt.`,
      type: "INVOICE",
      dedupeKey: `seed:cust-tech:partial:${invTechPartial.invoiceCode}`,
      data: {
        invoiceId: invTechPartial._id,
        invoiceCode: invTechPartial.invoiceCode,
        paidAmount: invTechPartial.paidAmount,
        remainingAmount: invTechPartial.remainingAmount,
      },
      isRead: false,
      createdAt: hoursAgo(3),
    },
    {
      userId: users.customerMech._id,
      title: "Nhắc nhở hóa đơn quá hạn",
      message: `Hóa đơn ${invMechOverdue.invoiceCode} đã quá hạn thanh toán 4 ngày. Vui lòng thanh toán để duy trì hạn mức công nợ.`,
      type: "INVOICE",
      dedupeKey: `seed:cust-mech:overdue:${invMechOverdue.invoiceCode}`,
      data: {
        invoiceId: invMechOverdue._id,
        invoiceCode: invMechOverdue.invoiceCode,
        remainingAmount: invMechOverdue.remainingAmount,
        dueDate: invMechOverdue.dueDate,
      },
      isRead: false,
      createdAt: hoursAgo(6),
    },
    {
      userId: users.customerFashion._id,
      title: "Đơn hàng đã giao thành công — Mời đánh giá",
      message: "Đơn hàng của bạn vừa được ký nhận thành công. Hãy chia sẻ đánh giá về tài xế và dịch vụ!",
      type: "FEEDBACK_REQUEST",
      dedupeKey: "seed:cust-fashion:feedback-req",
      data: {
        orderId: fashionOrders[0]?._id,
        orderCode: fashionOrders[0]?.orderCode,
      },
      isRead: false,
      createdAt: hoursAgo(2),
    },
    {
      userId: users.customerCoffee._id,
      title: "Hóa đơn kỳ mới đã phát hành",
      message: `Hóa đơn ${invCoffeeIssued.invoiceCode} với tổng tiền ${invCoffeeIssued.totalAmount.toLocaleString("vi-VN")} đ đã được phát hành.`,
      type: "INVOICE",
      dedupeKey: `seed:cust-coffee:issued:${invCoffeeIssued.invoiceCode}`,
      data: {
        invoiceId: invCoffeeIssued._id,
        invoiceCode: invCoffeeIssued.invoiceCode,
        totalAmount: invCoffeeIssued.totalAmount,
        dueDate: invCoffeeIssued.dueDate,
      },
      isRead: true,
      readAt: daysAgo(1),
      createdAt: daysAgo(2),
    },
    {
      userId: users.customerPharma._id,
      title: "Hóa đơn kỳ mới đã phát hành",
      message: `Hóa đơn ${invPharmaIssued.invoiceCode} hạn thanh toán Net-30 đã sẵn sàng trong mục Công nợ.`,
      type: "INVOICE",
      dedupeKey: `seed:cust-pharma:issued:${invPharmaIssued.invoiceCode}`,
      data: {
        invoiceId: invPharmaIssued._id,
        invoiceCode: invPharmaIssued.invoiceCode,
        totalAmount: invPharmaIssued.totalAmount,
      },
      isRead: false,
      createdAt: daysAgo(1),
    },
  ]);

  return {
    invoices: insertedInvoices,
    payments: insertedPayments,
    walletTransactions: walletTransactionDocs,
    codSettlements: insertedSettlements,
    maintenanceSchedules: scheduleDocs,
    maintenanceLogs: [...rootLogs, chainedLog],
    notifications: notificationDocs,
    counts: {
      invoices: insertedInvoices.length,
      payments: insertedPayments.length,
      walletTransactions: walletTransactionDocs.length,
      codSettlements: insertedSettlements.length,
      maintenanceSchedules: scheduleDocs.length,
      maintenanceLogs: rootLogs.length + 1,
      notifications: notificationDocs.length,
    },
  };
};
