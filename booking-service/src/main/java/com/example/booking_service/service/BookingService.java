package com.example.booking_service.service;

import com.example.booking_service.dtos.BookingsDTO;
import com.example.booking_service.entity.Booking;
import com.example.booking_service.exceptions.BookingNotFoundException;
import org.example.events.PaymentFailedEvent;
import org.example.events.PaymentSuccessEvent;

import java.util.List;

public interface BookingService {
    int createBooking(BookingsDTO bookingsDTO);
    List<Booking> getMyBookings();
    Booking getBookingById(int id) throws BookingNotFoundException;
    void handlePaymentSuccessEvent(PaymentSuccessEvent paymentSuccessEvent) throws BookingNotFoundException;
    void handlePaymentFailureEvent(PaymentFailedEvent paymentFailedEvent);
}
