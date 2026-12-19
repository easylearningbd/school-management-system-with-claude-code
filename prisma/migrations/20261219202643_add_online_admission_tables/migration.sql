-- CreateTable
CREATE TABLE `online_admission` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `application_no` VARCHAR(20) NOT NULL,
    `session_id` INTEGER NOT NULL,
    `class_id` INTEGER NOT NULL,
    `section_id` INTEGER NOT NULL,
    `shift_id` INTEGER NULL,
    `first_name` VARCHAR(50) NOT NULL,
    `last_name` VARCHAR(50) NOT NULL,
    `email` VARCHAR(255) NOT NULL,
    `date_of_birth` DATE NOT NULL,
    `gender` ENUM('MALE', 'FEMALE') NOT NULL,
    `religion` VARCHAR(20) NOT NULL,
    `place_of_birth` VARCHAR(100) NULL,
    `nationality` VARCHAR(100) NULL,
    `spoken_language` VARCHAR(100) NULL,
    `residence_address` VARCHAR(255) NULL,
    `attended_previously` BOOLEAN NOT NULL DEFAULT false,
    `previous_school_name` VARCHAR(150) NULL,
    `document_name` VARCHAR(100) NULL,
    `guardian_name` VARCHAR(100) NOT NULL,
    `guardian_phone` VARCHAR(20) NOT NULL,
    `guardian_profession` VARCHAR(100) NULL,
    `father_name` VARCHAR(100) NULL,
    `father_phone` VARCHAR(20) NULL,
    `father_nationality` VARCHAR(100) NULL,
    `father_profession` VARCHAR(100) NULL,
    `mother_name` VARCHAR(100) NULL,
    `mother_phone` VARCHAR(20) NULL,
    `mother_profession` VARCHAR(100) NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `reviewed_by` VARCHAR(191) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `submitted_ip_hash` CHAR(64) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `online_admission_application_no_key`(`application_no`),
    INDEX `online_admission_status_created_at_idx`(`status`, `created_at`),
    INDEX `online_admission_session_id_class_id_section_id_idx`(`session_id`, `class_id`, `section_id`),
    INDEX `online_admission_submitted_ip_hash_created_at_idx`(`submitted_ip_hash`, `created_at`),
    INDEX `online_admission_class_id_idx`(`class_id`),
    INDEX `online_admission_section_id_idx`(`section_id`),
    INDEX `online_admission_shift_id_idx`(`shift_id`),
    INDEX `online_admission_reviewed_by_idx`(`reviewed_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `online_admission_file` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `online_admission_id` INTEGER NOT NULL,
    `kind` ENUM('STUDENT_IMAGE', 'GUARDIAN_IMAGE', 'FATHER_IMAGE', 'MOTHER_IMAGE', 'DOCUMENT') NOT NULL,
    `storage_key` VARCHAR(64) NOT NULL,
    `original_name` VARCHAR(255) NOT NULL,
    `mime_type` VARCHAR(100) NOT NULL,
    `size_bytes` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `online_admission_file_storage_key_key`(`storage_key`),
    UNIQUE INDEX `online_admission_file_online_admission_id_kind_key`(`online_admission_id`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `online_admission_counter` (
    `year` SMALLINT NOT NULL,
    `last_no` INTEGER NOT NULL,

    PRIMARY KEY (`year`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `online_admission` ADD CONSTRAINT `online_admission_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `academic_session`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `online_admission` ADD CONSTRAINT `online_admission_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `class`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `online_admission` ADD CONSTRAINT `online_admission_section_id_fkey` FOREIGN KEY (`section_id`) REFERENCES `section`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `online_admission` ADD CONSTRAINT `online_admission_shift_id_fkey` FOREIGN KEY (`shift_id`) REFERENCES `shift`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `online_admission` ADD CONSTRAINT `online_admission_reviewed_by_fkey` FOREIGN KEY (`reviewed_by`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `online_admission_file` ADD CONSTRAINT `online_admission_file_online_admission_id_fkey` FOREIGN KEY (`online_admission_id`) REFERENCES `online_admission`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
