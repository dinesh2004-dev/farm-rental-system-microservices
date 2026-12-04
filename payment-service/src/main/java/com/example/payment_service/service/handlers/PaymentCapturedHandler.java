package com.example.payment_service.service.handlers;

import com.example.payment_service.service.PaymentEventHandler;

public class PaymentCapturedHandler implements PaymentEventHandler{

    @Override
    public String getEventType(){

        return "payment.captured";

    }

    @Override
    public void handle(String payload){

    }
}
