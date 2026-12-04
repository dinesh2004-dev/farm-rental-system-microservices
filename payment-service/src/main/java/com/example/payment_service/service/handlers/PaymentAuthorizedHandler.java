package com.example.payment_service.service.handlers;

import com.example.payment_service.service.PaymentEventHandler;

public class PaymentAuthorizedHandler implements PaymentEventHandler {

    @Override
    public String getEventType(){

        return "payment.authorized";

    }

    @Override
    public void handle(String payload){

    }
}
