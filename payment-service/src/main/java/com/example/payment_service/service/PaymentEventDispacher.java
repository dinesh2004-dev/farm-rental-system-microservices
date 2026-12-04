package com.example.payment_service.service;

import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class PaymentEventDispacher {

    private static Map<String,PaymentEventHandler> handlerMap;

    public PaymentEventDispacher(List<PaymentEventHandler> handlers){

        handlerMap = new HashMap<>();

        for(PaymentEventHandler handler : handlers){

            handlerMap.put(handler.getEventType(),handler);
        }
    }

    private void dispach(String eventType,String payload){

        PaymentEventHandler handler = handlerMap.get(eventType);

        if(handler != null){

            handler.handle(payload);
        }
    }
}
