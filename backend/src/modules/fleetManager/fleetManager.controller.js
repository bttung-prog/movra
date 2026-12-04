import { FLEET_MANAGER_MESSAGES } from "../../constants/messages.js";

import { ApiResponse } from "../../utils/ApiResponse.js";

import fleetManagerService from "./fleetManager.service.js";

const create = async (req, res, next) => {
  try {
    const fleetManager = await fleetManagerService.create(req.body);

    return ApiResponse.created(
      res,
      fleetManager,
      FLEET_MANAGER_MESSAGES.CREATE_SUCCESS,
    );
  } catch (error) {
    next(error);
  }
};

const getAll = async (req, res, next) => {
  try {
    const { page, limit, status } = req.query;
    const filter = status ? { status } : {};
    const result = await fleetManagerService.getAll({ filter, page, limit });

    return ApiResponse.success(
      res,
      result,
      FLEET_MANAGER_MESSAGES.GET_ALL_SUCCESS,
    );
  } catch (error) {
    next(error);
  }
};

const getById = async (req, res, next) => {
  try {
    const fleetManager = await fleetManagerService.getById(
      req.params.fleetManagerId,
    );

    return ApiResponse.success(
      res,
      fleetManager,
      FLEET_MANAGER_MESSAGES.GET_ONE_SUCCESS,
    );
  } catch (error) {
    next(error);
  }
};

const getByUserId = async (req, res, next) => {
  try {
    const fleetManager = await fleetManagerService.getByUserId(
      req.params.userId,
    );

    return ApiResponse.success(
      res,
      fleetManager,
      FLEET_MANAGER_MESSAGES.GET_ONE_SUCCESS,
    );
  } catch (error) {
    next(error);
  }
};

const getByCode = async (req, res, next) => {
  try {
    const fleetManager = await fleetManagerService.getByCode(
      req.params.fleetManagerCode,
    );

    return ApiResponse.success(
      res,
      fleetManager,
      FLEET_MANAGER_MESSAGES.GET_ONE_SUCCESS,
    );
  } catch (error) {
    next(error);
  }
};

const getMyProfile = async (req, res, next) => {
  try {
    const fleetManager = await fleetManagerService.getMyProfile(
      req.user.userId,
    );

    return ApiResponse.success(
      res,
      fleetManager,
      FLEET_MANAGER_MESSAGES.GET_PROFILE_SUCCESS,
    );
  } catch (error) {
    next(error);
  }
};

const updateStatus = async (req, res, next) => {
  try {
    const fleetManager = await fleetManagerService.updateStatus(
      req.params.fleetManagerId,
      req.body.status,
    );

    return ApiResponse.success(
      res,
      fleetManager,
      FLEET_MANAGER_MESSAGES.UPDATE_STATUS_SUCCESS,
    );
  } catch (error) {
    next(error);
  }
};

const deleteById = async (req, res, next) => {
  try {
    const fleetManager = await fleetManagerService.deleteById(
      req.params.fleetManagerId,
    );

    return ApiResponse.success(
      res,
      fleetManager,
      FLEET_MANAGER_MESSAGES.DELETE_SUCCESS,
    );
  } catch (error) {
    next(error);
  }
};

export default {
  create,
  getAll,
  getById,
  getByUserId,
  getByCode,
  getMyProfile,
  updateStatus,
  deleteById,
};
