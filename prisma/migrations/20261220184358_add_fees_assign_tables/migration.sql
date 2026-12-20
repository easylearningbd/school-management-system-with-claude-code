-- CreateTable
CREATE TABLE `fees_assign` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `session_id` INTEGER NOT NULL,
    `fees_group_id` INTEGER NOT NULL,
    `class_id` INTEGER NOT NULL,
    `section_id` INTEGER NOT NULL,
    `gender` ENUM('MALE', 'FEMALE') NULL,
    `student_category_id` INTEGER NULL,
    `created_by` VARCHAR(191) NOT NULL,
    `updated_by` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `fees_assign_fees_group_id_idx`(`fees_group_id`),
    INDEX `fees_assign_class_id_idx`(`class_id`),
    INDEX `fees_assign_section_id_idx`(`section_id`),
    INDEX `fees_assign_student_category_id_idx`(`student_category_id`),
    INDEX `fees_assign_created_by_idx`(`created_by`),
    INDEX `fees_assign_updated_by_idx`(`updated_by`),
    UNIQUE INDEX `uq_fees_assign_session_group_class_section`(`session_id`, `fees_group_id`, `class_id`, `section_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `student_fee` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `fees_assign_id` INTEGER NOT NULL,
    `student_id` INTEGER NOT NULL,
    `fees_master_id` INTEGER NOT NULL,
    `amount` DECIMAL(10, 2) NOT NULL,
    `discount` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `tax_amount` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `paid_amount` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `status` ENUM('UNPAID', 'PARTIAL', 'PAID') NOT NULL DEFAULT 'UNPAID',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `student_fee_fees_assign_id_idx`(`fees_assign_id`),
    INDEX `student_fee_fees_master_id_idx`(`fees_master_id`),
    UNIQUE INDEX `uq_student_fee_student_master`(`student_id`, `fees_master_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fees_assign` ADD CONSTRAINT `fees_assign_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `academic_session`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fees_assign` ADD CONSTRAINT `fees_assign_fees_group_id_fkey` FOREIGN KEY (`fees_group_id`) REFERENCES `fees_group`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fees_assign` ADD CONSTRAINT `fees_assign_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `class`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fees_assign` ADD CONSTRAINT `fees_assign_section_id_fkey` FOREIGN KEY (`section_id`) REFERENCES `section`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fees_assign` ADD CONSTRAINT `fees_assign_student_category_id_fkey` FOREIGN KEY (`student_category_id`) REFERENCES `student_category`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fees_assign` ADD CONSTRAINT `fees_assign_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fees_assign` ADD CONSTRAINT `fees_assign_updated_by_fkey` FOREIGN KEY (`updated_by`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_fee` ADD CONSTRAINT `student_fee_fees_assign_id_fkey` FOREIGN KEY (`fees_assign_id`) REFERENCES `fees_assign`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_fee` ADD CONSTRAINT `student_fee_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `student`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_fee` ADD CONSTRAINT `student_fee_fees_master_id_fkey` FOREIGN KEY (`fees_master_id`) REFERENCES `fees_master`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
