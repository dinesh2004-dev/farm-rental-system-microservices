package com.example.equipment_service.service.impl;

import com.example.equipment_service.Mapper.EquipmentMapper;
import com.example.equipment_service.Repository.EquipmentRepository;
import com.example.equipment_service.dtos.EquipmentDTO;
import com.example.equipment_service.entity.Equipment;
import com.example.equipment_service.producer.EquipmentEventProducer;
import com.example.equipment_service.service.EquipmentService;
import com.example.equipment_service.util.AuthUtil;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;

@Service
public class EquipmentServiceImpl implements EquipmentService {

    @Autowired
    private EquipmentRepository equipmentRepository;

    @Autowired
    private EquipmentEventProducer equipmentEventProducer;

    @Autowired
    private EquipmentMapper mapper;

    @PreAuthorize("hasRole('Lender') or hasRole('Admin')")
    @Override
    public int saveEquipment(EquipmentDTO equipmentDTO) {
        if (equipmentDTO.getEquipmentName() == null || equipmentDTO.getEquipmentName().trim().isEmpty()) {
            throw new IllegalArgumentException("equipmentName must not be null or empty");
        }

        int userId = Integer.parseInt(Objects.requireNonNull(AuthUtil.getUserId()));
        Equipment equipment = mapper.equipmentDtoToEquipment(equipmentDTO);
        equipment.setOwnerId(userId);
        equipment.setAvailable(true);

        equipmentRepository.save(equipment);

        return equipment.getId();
    }

    @Override
    @Transactional
    public boolean reserveEquipment(int equipmentId) {


        int updated = equipmentRepository.reserveIfAvailable(equipmentId);

        return updated == 1;
    }

    @Override
    public Equipment getEquipmentById(int id) {
        Equipment equipment = equipmentRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Equipment not found with id: " + id));
        return equipment;
    }

    @Override
    public EquipmentDTO getEquipmentDTOById(int id) {
        Equipment equipment = equipmentRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Equipment not found with id: " + id));
        return mapper.equipmentToEquipmentDto(equipment);
    }

    @Override
    public List<EquipmentDTO> getAllEquipments() {
        return equipmentRepository.findAll().stream()
                .map(mapper::equipmentToEquipmentDto)
                .collect(Collectors.toList());
    }

    @Override
    public List<EquipmentDTO> getEquipmentsByUserId(int userId) {
        List<Equipment> equipments = equipmentRepository.findByOwnerId(userId);
        return equipments.stream()
                .map(equipment -> mapper.equipmentToEquipmentDto(equipment))
                .collect(Collectors.toList());
    }
}
