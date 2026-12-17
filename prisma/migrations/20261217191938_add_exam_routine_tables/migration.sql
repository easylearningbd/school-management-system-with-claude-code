-- CreateTable
CREATE TABLE `exam_routine` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `session_id` INTEGER NOT NULL,
    `class_id` INTEGER NOT NULL,
    `section_id` INTEGER NOT NULL,
    `exam_type_id` INTEGER NOT NULL,
    `exam_date` DATE NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `exam_routine_class_id_idx`(`class_id`),
    INDEX `exam_routine_section_id_idx`(`section_id`),
    INDEX `exam_routine_exam_type_id_idx`(`exam_type_id`),
    UNIQUE INDEX `uq_exam_routine_day`(`session_id`, `class_id`, `section_id`, `exam_type_id`, `exam_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `exam_routine_paper` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `exam_routine_id` INTEGER NOT NULL,
    `subject_id` INTEGER NOT NULL,
    `time_schedule_id` INTEGER NOT NULL,
    `class_room_id` INTEGER NOT NULL,
    `session_id` INTEGER NOT NULL,
    `class_id` INTEGER NOT NULL,
    `section_id` INTEGER NOT NULL,
    `exam_type_id` INTEGER NOT NULL,
    `exam_date` DATE NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `exam_routine_paper_subject_id_idx`(`subject_id`),
    INDEX `exam_routine_paper_time_schedule_id_idx`(`time_schedule_id`),
    INDEX `exam_routine_paper_class_room_id_idx`(`class_room_id`),
    UNIQUE INDEX `uq_paper_routine_slot`(`exam_routine_id`, `time_schedule_id`),
    UNIQUE INDEX `uq_paper_exam_subject`(`session_id`, `class_id`, `section_id`, `exam_type_id`, `subject_id`),
    UNIQUE INDEX `uq_paper_room_slot`(`exam_date`, `time_schedule_id`, `class_room_id`),
    UNIQUE INDEX `uq_paper_class_slot`(`class_id`, `section_id`, `exam_date`, `time_schedule_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `exam_routine` ADD CONSTRAINT `exam_routine_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `academic_session`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_routine` ADD CONSTRAINT `exam_routine_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `class`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_routine` ADD CONSTRAINT `exam_routine_section_id_fkey` FOREIGN KEY (`section_id`) REFERENCES `section`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_routine` ADD CONSTRAINT `exam_routine_exam_type_id_fkey` FOREIGN KEY (`exam_type_id`) REFERENCES `exam_type`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_routine_paper` ADD CONSTRAINT `exam_routine_paper_exam_routine_id_fkey` FOREIGN KEY (`exam_routine_id`) REFERENCES `exam_routine`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_routine_paper` ADD CONSTRAINT `exam_routine_paper_subject_id_fkey` FOREIGN KEY (`subject_id`) REFERENCES `subject`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_routine_paper` ADD CONSTRAINT `exam_routine_paper_time_schedule_id_fkey` FOREIGN KEY (`time_schedule_id`) REFERENCES `time_schedule`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_routine_paper` ADD CONSTRAINT `exam_routine_paper_class_room_id_fkey` FOREIGN KEY (`class_room_id`) REFERENCES `class_room`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
