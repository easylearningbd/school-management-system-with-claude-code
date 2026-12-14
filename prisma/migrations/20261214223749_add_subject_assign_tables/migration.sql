-- CreateTable
CREATE TABLE `subject_assign` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `session_id` INTEGER NOT NULL,
    `class_id` INTEGER NOT NULL,
    `section_id` INTEGER NOT NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `subject_assign_class_id_idx`(`class_id`),
    INDEX `subject_assign_section_id_idx`(`section_id`),
    UNIQUE INDEX `subject_assign_session_id_class_id_section_id_key`(`session_id`, `class_id`, `section_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `subject_assign_item` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `subject_assign_id` INTEGER NOT NULL,
    `subject_id` INTEGER NOT NULL,
    `teacher_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `subject_assign_item_subject_id_idx`(`subject_id`),
    INDEX `subject_assign_item_teacher_id_idx`(`teacher_id`),
    UNIQUE INDEX `subject_assign_item_subject_assign_id_subject_id_key`(`subject_assign_id`, `subject_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `subject_assign` ADD CONSTRAINT `subject_assign_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `academic_session`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `subject_assign` ADD CONSTRAINT `subject_assign_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `class`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `subject_assign` ADD CONSTRAINT `subject_assign_section_id_fkey` FOREIGN KEY (`section_id`) REFERENCES `section`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `subject_assign_item` ADD CONSTRAINT `subject_assign_item_subject_assign_id_fkey` FOREIGN KEY (`subject_assign_id`) REFERENCES `subject_assign`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `subject_assign_item` ADD CONSTRAINT `subject_assign_item_subject_id_fkey` FOREIGN KEY (`subject_id`) REFERENCES `subject`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `subject_assign_item` ADD CONSTRAINT `subject_assign_item_teacher_id_fkey` FOREIGN KEY (`teacher_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
