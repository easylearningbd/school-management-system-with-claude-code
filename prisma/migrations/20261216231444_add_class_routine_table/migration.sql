-- CreateTable
CREATE TABLE `class_routine` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `session_id` INTEGER NOT NULL,
    `class_id` INTEGER NOT NULL,
    `section_id` INTEGER NOT NULL,
    `shift_id` INTEGER NULL,
    `day` ENUM('SAT', 'SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI') NOT NULL,
    `time_schedule_id` INTEGER NOT NULL,
    `subject_id` INTEGER NOT NULL,
    `teacher_id` VARCHAR(191) NOT NULL,
    `class_room_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `class_routine_class_id_idx`(`class_id`),
    INDEX `class_routine_section_id_idx`(`section_id`),
    INDEX `class_routine_shift_id_idx`(`shift_id`),
    INDEX `class_routine_time_schedule_id_idx`(`time_schedule_id`),
    INDEX `class_routine_subject_id_idx`(`subject_id`),
    INDEX `class_routine_teacher_id_idx`(`teacher_id`),
    INDEX `class_routine_class_room_id_idx`(`class_room_id`),
    UNIQUE INDEX `uq_routine_class_slot`(`session_id`, `class_id`, `section_id`, `day`, `time_schedule_id`),
    UNIQUE INDEX `uq_routine_teacher_slot`(`session_id`, `day`, `time_schedule_id`, `teacher_id`),
    UNIQUE INDEX `uq_routine_room_slot`(`session_id`, `day`, `time_schedule_id`, `class_room_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `class_routine` ADD CONSTRAINT `class_routine_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `academic_session`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `class_routine` ADD CONSTRAINT `class_routine_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `class`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `class_routine` ADD CONSTRAINT `class_routine_section_id_fkey` FOREIGN KEY (`section_id`) REFERENCES `section`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `class_routine` ADD CONSTRAINT `class_routine_shift_id_fkey` FOREIGN KEY (`shift_id`) REFERENCES `shift`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `class_routine` ADD CONSTRAINT `class_routine_time_schedule_id_fkey` FOREIGN KEY (`time_schedule_id`) REFERENCES `time_schedule`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `class_routine` ADD CONSTRAINT `class_routine_subject_id_fkey` FOREIGN KEY (`subject_id`) REFERENCES `subject`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `class_routine` ADD CONSTRAINT `class_routine_teacher_id_fkey` FOREIGN KEY (`teacher_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `class_routine` ADD CONSTRAINT `class_routine_class_room_id_fkey` FOREIGN KEY (`class_room_id`) REFERENCES `class_room`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
