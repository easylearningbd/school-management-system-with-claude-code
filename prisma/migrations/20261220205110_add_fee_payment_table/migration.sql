-- CreateTable
CREATE TABLE `fee_payment` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `student_fee_id` INTEGER NOT NULL,
    `student_id` INTEGER NOT NULL,
    `amount` DECIMAL(10, 2) NOT NULL,
    `discount` DECIMAL(10, 2) NOT NULL,
    `tax` DECIMAL(10, 2) NOT NULL,
    `fine` DECIMAL(10, 2) NOT NULL,
    `total_paid` DECIMAL(10, 2) NOT NULL,
    `payment_method` ENUM('CASH', 'ONLINE', 'CHEQUE') NOT NULL,
    `reference_no` VARCHAR(50) NULL,
    `payment_date` DATE NOT NULL,
    `collected_by` VARCHAR(191) NOT NULL,
    `reverted_at` DATETIME(3) NULL,
    `reverted_by` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `fee_payment_student_fee_id_idx`(`student_fee_id`),
    INDEX `fee_payment_student_id_payment_date_idx`(`student_id`, `payment_date`),
    INDEX `fee_payment_collected_by_idx`(`collected_by`),
    INDEX `fee_payment_reverted_by_idx`(`reverted_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fee_payment` ADD CONSTRAINT `fee_payment_student_fee_id_fkey` FOREIGN KEY (`student_fee_id`) REFERENCES `student_fee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fee_payment` ADD CONSTRAINT `fee_payment_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `student`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fee_payment` ADD CONSTRAINT `fee_payment_collected_by_fkey` FOREIGN KEY (`collected_by`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fee_payment` ADD CONSTRAINT `fee_payment_reverted_by_fkey` FOREIGN KEY (`reverted_by`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
