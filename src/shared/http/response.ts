import type { Response } from "express";

export function sendData<T>(
  res: Response,
  data: T,
  message: string,
  status = 200,
) {
  res.status(status).json({
    success: true,
    message,
    data,
  });
}
