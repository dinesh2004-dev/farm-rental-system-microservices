package com.example.payment_service.service;

public interface PaymentEventHandler {

    String getEventType();
    void handle(String payload);
}
