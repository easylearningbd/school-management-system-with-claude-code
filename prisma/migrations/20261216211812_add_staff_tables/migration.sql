-- CreateTable
CREATE TABLE `staff` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` VARCHAR(191) NOT NULL,
    `staff_code` VARCHAR(20) NOT NULL,
    `designation_id` INTEGER NOT NULL,
    `department_id` INTEGER NOT NULL,
    `first_name` VARCHAR(50) NOT NULL,
    `last_name` VARCHAR(50) NULL,
    `father_name` VARCHAR(100) NULL,
    `mother_name` VARCHAR(100) NULL,
    `gender` ENUM('MALE', 'FEMALE') NOT NULL,
    `date_of_birth` DATE NOT NULL,
    `joining_date` DATE NULL,
    `marital_status` ENUM('MARRIED', 'UNMARRIED') NULL,
    `phone` VARCHAR(20) NOT NULL,
    `phone_digits` VARCHAR(20) NOT NULL,
    `emergency_contact` VARCHAR(20) NULL,
    `basic_salary` DECIMAL(12, 2) NOT NULL,
    `current_address` VARCHAR(255) NULL,
    `permanent_address` VARCHAR(255) NULL,
    `image_file_id` INTEGER NULL,
    `must_change_password` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `staff_user_id_key`(`user_id`),
    UNIQUE INDEX `staff_staff_code_key`(`staff_code`),
    UNIQUE INDEX `staff_phone_digits_key`(`phone_digits`),
    UNIQUE INDEX `staff_image_file_id_key`(`image_file_id`),
    INDEX `staff_designation_id_idx`(`designation_id`),
    INDEX `staff_department_id_idx`(`department_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `staff_document` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `staff_id` INTEGER NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `file_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `staff_document_file_id_key`(`file_id`),
    INDEX `staff_document_staff_id_idx`(`staff_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `staff` ADD CONSTRAINT `staff_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `staff` ADD CONSTRAINT `staff_designation_id_fkey` FOREIGN KEY (`designation_id`) REFERENCES `designation`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `staff` ADD CONSTRAINT `staff_department_id_fkey` FOREIGN KEY (`department_id`) REFERENCES `department`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `staff` ADD CONSTRAINT `staff_image_file_id_fkey` FOREIGN KEY (`image_file_id`) REFERENCES `file`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `staff_document` ADD CONSTRAINT `staff_document_staff_id_fkey` FOREIGN KEY (`staff_id`) REFERENCES `staff`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `staff_document` ADD CONSTRAINT `staff_document_file_id_fkey` FOREIGN KEY (`file_id`) REFERENCES `file`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
