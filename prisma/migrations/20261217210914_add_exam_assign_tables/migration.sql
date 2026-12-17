-- CreateTable
CREATE TABLE `exam_assign` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `session_id` INTEGER NOT NULL,
    `exam_type_id` INTEGER NOT NULL,
    `class_id` INTEGER NOT NULL,
    `section_id` INTEGER NOT NULL,
    `subject_id` INTEGER NOT NULL,
    `total_mark` DECIMAL(6, 2) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `exam_assign_exam_type_id_idx`(`exam_type_id`),
    INDEX `exam_assign_class_id_idx`(`class_id`),
    INDEX `exam_assign_section_id_idx`(`section_id`),
    INDEX `exam_assign_subject_id_idx`(`subject_id`),
    UNIQUE INDEX `uq_exam_assign`(`session_id`, `exam_type_id`, `class_id`, `section_id`, `subject_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `exam_assign_part` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `exam_assign_id` INTEGER NOT NULL,
    `title` VARCHAR(50) NOT NULL,
    `mark` DECIMAL(6, 2) NOT NULL,
    `sort_order` SMALLINT NOT NULL,

    UNIQUE INDEX `uq_exam_assign_part_title`(`exam_assign_id`, `title`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `exam_assign` ADD CONSTRAINT `exam_assign_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `academic_session`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_assign` ADD CONSTRAINT `exam_assign_exam_type_id_fkey` FOREIGN KEY (`exam_type_id`) REFERENCES `exam_type`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_assign` ADD CONSTRAINT `exam_assign_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `class`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_assign` ADD CONSTRAINT `exam_assign_section_id_fkey` FOREIGN KEY (`section_id`) REFERENCES `section`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_assign` ADD CONSTRAINT `exam_assign_subject_id_fkey` FOREIGN KEY (`subject_id`) REFERENCES `subject`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exam_assign_part` ADD CONSTRAINT `exam_assign_part_exam_assign_id_fkey` FOREIGN KEY (`exam_assign_id`) REFERENCES `exam_assign`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
