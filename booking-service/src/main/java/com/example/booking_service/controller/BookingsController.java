package com.example.booking_service.controller;

import com.example.booking_service.dtos.BookingsDTO;
import com.example.booking_service.entity.Booking;
import com.example.booking_service.exceptions.BookingNotFoundException;
import com.example.booking_service.service.BookingService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/bookings")
public class BookingsController {

    @Autowired
    private BookingService bookingService;

    @PostMapping("/create")
    public ResponseEntity<Integer> createBooking(@RequestBody BookingsDTO bookingsDTO) {

        int id = bookingService.createBooking(bookingsDTO);
        return ResponseEntity.status(HttpStatus.CREATED).body((id));

    }

    @GetMapping("/my")
    public ResponseEntity<List<Booking>> getMyBookings() {
        return ResponseEntity.status(HttpStatus.OK).body(bookingService.getMyBookings());
    }

    @GetMapping("/{id}")
    public ResponseEntity<Booking> getBookingById(@PathVariable int id) throws BookingNotFoundException {
        return ResponseEntity.status(HttpStatus.OK).body(bookingService.getBookingById(id));
    }

}
