import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  acceptQuotationAndCreateBooking,
  cancelBooking,
  completeBooking,
  getBookingById,
  listMyBookings,
  startBooking,
} from './booking.service';
import type {
  CancelBookingInput,
  CompleteBookingInput,
  CreateBookingInput,
  ListBookingsQuery,
} from './booking.validator';

export const createBookingHandler = asyncHandler(async (req: Request, res: Response) => {
  const { quotationId } = req.body as CreateBookingInput;
  const booking = await acceptQuotationAndCreateBooking(quotationId, req.user!);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Quotation accepted and booking confirmed',
    data: { booking },
  });
});

export const listMyBookingsHandler = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListBookingsQuery;
  const result = await listMyBookings(req.user!, query);

  return sendSuccess(res, {
    message: 'Bookings fetched successfully',
    data: { bookings: result.bookings },
    meta: result.meta,
  });
});

export const getBookingByIdHandler = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params as { id: string };
  const booking = await getBookingById(id, req.user!);

  return sendSuccess(res, {
    message: 'Booking details fetched successfully',
    data: { booking },
  });
});

export const startBookingHandler = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params as { id: string };
  const booking = await startBooking(id, req.user!);

  return sendSuccess(res, {
    message: 'Booking marked as in progress',
    data: { booking },
  });
});

export const completeBookingHandler = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params as { id: string };
  const input = req.body as CompleteBookingInput;
  const booking = await completeBooking(id, req.user!, input);

  return sendSuccess(res, {
    message: 'Booking completed successfully',
    data: { booking },
  });
});

export const cancelBookingHandler = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params as { id: string };
  const input = req.body as CancelBookingInput;
  const booking = await cancelBooking(id, req.user!, input);

  return sendSuccess(res, {
    message: 'Booking cancelled successfully',
    data: { booking },
  });
});
