import { Router } from "express";
import { sendData } from "../../../shared/http/response.js";
import {
  getNigerianBanks,
  resolveBankAccount,
} from "../services/bank-service.js";

export const bankRouter = Router();

bankRouter.get("/", async (_req, res) => {
  const banks = await getNigerianBanks();
  sendData(res, banks, "Banks retrieved");
});

bankRouter.get("/resolve", async (req, res) => {
  const result = await resolveBankAccount({
    accountNumber: req.query.accountNumber,
    bankCode: req.query.bankCode,
  });
  sendData(res, result, "Account resolved");
});
