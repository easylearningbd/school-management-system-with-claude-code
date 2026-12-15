-- CreateTable
CREATE TABLE `student` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` VARCHAR(191) NOT NULL,
    `admission_no` VARCHAR(20) NOT NULL,
    `first_name` VARCHAR(50) NOT NULL,
    `last_name` VARCHAR(50) NOT NULL,
    `arabic_name` VARCHAR(100) NULL,
    `date_of_birth` DATE NOT NULL,
    `admission_date` DATE NOT NULL,
    `gender` ENUM('MALE', 'FEMALE') NULL,
    `religion` VARCHAR(20) NULL,
    `blood_group` VARCHAR(3) NULL,
    `student_category_id` INTEGER NULL,
    `guardian_id` INTEGER NOT NULL,
    `attended_previously` BOOLEAN NOT NULL DEFAULT false,
    `previous_school_info` TEXT NULL,
    `previous_school_file_id` INTEGER NULL,
    `mobile` VARCHAR(20) NULL,
    `emergency_contact` VARCHAR(20) NULL,
    `email` VARCHAR(255) NULL,
    `residence_address` VARCHAR(255) NULL,
    `health_status` VARCHAR(255) NULL,
    `place_of_birth` VARCHAR(100) NULL,
    `nationality` VARCHAR(100) NULL,
    `spoken_language` VARCHAR(100) NULL,
    `id_certificate` VARCHAR(100) NULL,
    `cpr_number` VARCHAR(50) NULL,
    `rank_in_family` TINYINT NOT NULL DEFAULT 1,
    `siblings_count` TINYINT NOT NULL DEFAULT 0,
    `image_file_id` INTEGER NULL,
    `must_change_password` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `student_user_id_key`(`user_id`),
    UNIQUE INDEX `student_admission_no_key`(`admission_no`),
    UNIQUE INDEX `student_previous_school_file_id_key`(`previous_school_file_id`),
    UNIQUE INDEX `student_email_key`(`email`),
    UNIQUE INDEX `student_image_file_id_key`(`image_file_id`),
    INDEX `student_student_category_id_idx`(`student_category_id`),
    INDEX `student_guardian_id_idx`(`guardian_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `student_enrollment` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `student_id` INTEGER NOT NULL,
    `session_id` INTEGER NOT NULL,
    `class_id` INTEGER NOT NULL,
    `section_id` INTEGER NOT NULL,
    `shift_id` INTEGER NULL,
    `roll_no` SMALLINT NOT NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `student_enrollment_class_id_idx`(`class_id`),
    INDEX `student_enrollment_section_id_idx`(`section_id`),
    INDEX `student_enrollment_shift_id_idx`(`shift_id`),
    UNIQUE INDEX `student_enrollment_student_id_session_id_key`(`student_id`, `session_id`),
    UNIQUE INDEX `student_enrollment_session_id_class_id_section_id_roll_no_key`(`session_id`, `class_id`, `section_id`, `roll_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `student_document` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `student_id` INTEGER NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `file_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `student_document_file_id_key`(`file_id`),
    INDEX `student_document_student_id_idx`(`student_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `student` ADD CONSTRAINT `student_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student` ADD CONSTRAINT `student_student_category_id_fkey` FOREIGN KEY (`student_category_id`) REFERENCES `student_category`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student` ADD CONSTRAINT `student_guardian_id_fkey` FOREIGN KEY (`guardian_id`) REFERENCES `guardian`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student` ADD CONSTRAINT `student_previous_school_file_id_fkey` FOREIGN KEY (`previous_school_file_id`) REFERENCES `file`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student` ADD CONSTRAINT `student_image_file_id_fkey` FOREIGN KEY (`image_file_id`) REFERENCES `file`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_enrollment` ADD CONSTRAINT `student_enrollment_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `student`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_enrollment` ADD CONSTRAINT `student_enrollment_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `academic_session`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_enrollment` ADD CONSTRAINT `student_enrollment_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `class`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_enrollment` ADD CONSTRAINT `student_enrollment_section_id_fkey` FOREIGN KEY (`section_id`) REFERENCES `section`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_enrollment` ADD CONSTRAINT `student_enrollment_shift_id_fkey` FOREIGN KEY (`shift_id`) REFERENCES `shift`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_document` ADD CONSTRAINT `student_document_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `student`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_document` ADD CONSTRAINT `student_document_file_id_fkey` FOREIGN KEY (`file_id`) REFERENCES `file`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
