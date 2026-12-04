package com.example.payment_service.service.handlers;

import com.example.payment_service.service.PaymentEventHandler;
import org.springframework.stereotype.Service;

@Service
public class PaymentFailedHandler implements PaymentEventHandler {

    @Override
    public String getEventType(){

        return "payment.failed";

    }

    @Override
    public void handle(String payload){

    }

}
