-- CreateTable
CREATE TABLE `fees_master` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `session_id` INTEGER NOT NULL,
    `fees_group_id` INTEGER NOT NULL,
    `fees_type_id` INTEGER NOT NULL,
    `due_date` DATE NOT NULL,
    `amount` DECIMAL(10, 2) NOT NULL,
    `fine_type` ENUM('NONE', 'PERCENTAGE', 'FIXED') NOT NULL DEFAULT 'NONE',
    `fine_percentage` DECIMAL(5, 2) NOT NULL DEFAULT 0,
    `fine_amount` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `fees_master_fees_group_id_idx`(`fees_group_id`),
    INDEX `fees_master_fees_type_id_idx`(`fees_type_id`),
    UNIQUE INDEX `uq_fees_master_session_group_type`(`session_id`, `fees_group_id`, `fees_type_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fees_master` ADD CONSTRAINT `fees_master_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `academic_session`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fees_master` ADD CONSTRAINT `fees_master_fees_group_id_fkey` FOREIGN KEY (`fees_group_id`) REFERENCES `fees_group`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fees_master` ADD CONSTRAINT `fees_master_fees_type_id_fkey` FOREIGN KEY (`fees_type_id`) REFERENCES `fees_type`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
