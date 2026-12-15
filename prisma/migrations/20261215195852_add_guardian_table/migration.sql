-- CreateTable
CREATE TABLE `guardian` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(100) NOT NULL,
    `phone` VARCHAR(20) NOT NULL,
    `phone_digits` VARCHAR(20) NOT NULL,
    `email` VARCHAR(255) NULL,
    `profession` VARCHAR(100) NULL,
    `relation` VARCHAR(50) NULL,
    `address` VARCHAR(255) NULL,
    `position` VARCHAR(100) NULL,
    `place_of_work` VARCHAR(150) NULL,
    `image_file_id` INTEGER NULL,
    `father_name` VARCHAR(100) NULL,
    `father_profession` VARCHAR(100) NULL,
    `father_nationality` VARCHAR(100) NULL,
    `father_phone` VARCHAR(20) NULL,
    `father_id_number` VARCHAR(50) NULL,
    `father_image_file_id` INTEGER NULL,
    `mother_name` VARCHAR(100) NULL,
    `mother_profession` VARCHAR(100) NULL,
    `mother_phone` VARCHAR(20) NULL,
    `mother_id_number` VARCHAR(50) NULL,
    `mother_image_file_id` INTEGER NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `guardian_phone_digits_key`(`phone_digits`),
    UNIQUE INDEX `guardian_image_file_id_key`(`image_file_id`),
    UNIQUE INDEX `guardian_father_image_file_id_key`(`father_image_file_id`),
    UNIQUE INDEX `guardian_mother_image_file_id_key`(`mother_image_file_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `guardian` ADD CONSTRAINT `guardian_image_file_id_fkey` FOREIGN KEY (`image_file_id`) REFERENCES `file`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `guardian` ADD CONSTRAINT `guardian_father_image_file_id_fkey` FOREIGN KEY (`father_image_file_id`) REFERENCES `file`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `guardian` ADD CONSTRAINT `guardian_mother_image_file_id_fkey` FOREIGN KEY (`mother_image_file_id`) REFERENCES `file`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
