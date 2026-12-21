-- CreateTable
CREATE TABLE `student_promotion` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `student_id` INTEGER NOT NULL,
    `from_session_id` INTEGER NOT NULL,
    `from_class_id` INTEGER NOT NULL,
    `from_section_id` INTEGER NOT NULL,
    `from_roll_no` SMALLINT NOT NULL,
    `to_session_id` INTEGER NOT NULL,
    `to_class_id` INTEGER NOT NULL,
    `to_section_id` INTEGER NOT NULL,
    `to_roll_no` SMALLINT NOT NULL,
    `result` ENUM('PASS', 'FAIL', 'PENDING') NOT NULL,
    `promoted_by` VARCHAR(191) NOT NULL,
    `promoted_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `student_promotion_student_id_idx`(`student_id`),
    INDEX `student_promotion_from_session_id_idx`(`from_session_id`),
    INDEX `student_promotion_from_class_id_idx`(`from_class_id`),
    INDEX `student_promotion_from_section_id_idx`(`from_section_id`),
    INDEX `student_promotion_to_session_id_idx`(`to_session_id`),
    INDEX `student_promotion_to_class_id_idx`(`to_class_id`),
    INDEX `student_promotion_to_section_id_idx`(`to_section_id`),
    INDEX `student_promotion_promoted_by_idx`(`promoted_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `student_promotion` ADD CONSTRAINT `student_promotion_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `student`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_promotion` ADD CONSTRAINT `student_promotion_from_session_id_fkey` FOREIGN KEY (`from_session_id`) REFERENCES `academic_session`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_promotion` ADD CONSTRAINT `student_promotion_from_class_id_fkey` FOREIGN KEY (`from_class_id`) REFERENCES `class`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_promotion` ADD CONSTRAINT `student_promotion_from_section_id_fkey` FOREIGN KEY (`from_section_id`) REFERENCES `section`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_promotion` ADD CONSTRAINT `student_promotion_to_session_id_fkey` FOREIGN KEY (`to_session_id`) REFERENCES `academic_session`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_promotion` ADD CONSTRAINT `student_promotion_to_class_id_fkey` FOREIGN KEY (`to_class_id`) REFERENCES `class`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_promotion` ADD CONSTRAINT `student_promotion_to_section_id_fkey` FOREIGN KEY (`to_section_id`) REFERENCES `section`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_promotion` ADD CONSTRAINT `student_promotion_promoted_by_fkey` FOREIGN KEY (`promoted_by`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
