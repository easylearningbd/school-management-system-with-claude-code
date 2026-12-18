-- CreateTable
CREATE TABLE `marks_register` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `session_id` INTEGER NOT NULL,
    `exam_assign_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `marks_register_session_id_idx`(`session_id`),
    UNIQUE INDEX `uq_marks_register_assign`(`exam_assign_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `marks_register_entry` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `marks_register_id` INTEGER NOT NULL,
    `student_id` INTEGER NOT NULL,
    `is_absent` BOOLEAN NOT NULL DEFAULT false,
    `obtained_total` DECIMAL(6, 2) NOT NULL,

    INDEX `marks_register_entry_student_id_idx`(`student_id`),
    UNIQUE INDEX `uq_marks_entry_student`(`marks_register_id`, `student_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `marks_register_entry_part` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `entry_id` INTEGER NOT NULL,
    `exam_assign_part_id` INTEGER NOT NULL,
    `mark` DECIMAL(6, 2) NOT NULL,

    INDEX `marks_register_entry_part_exam_assign_part_id_idx`(`exam_assign_part_id`),
    UNIQUE INDEX `uq_marks_entry_part`(`entry_id`, `exam_assign_part_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `marks_register` ADD CONSTRAINT `marks_register_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `academic_session`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `marks_register` ADD CONSTRAINT `marks_register_exam_assign_id_fkey` FOREIGN KEY (`exam_assign_id`) REFERENCES `exam_assign`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `marks_register_entry` ADD CONSTRAINT `marks_register_entry_marks_register_id_fkey` FOREIGN KEY (`marks_register_id`) REFERENCES `marks_register`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `marks_register_entry` ADD CONSTRAINT `marks_register_entry_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `student`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `marks_register_entry_part` ADD CONSTRAINT `marks_register_entry_part_entry_id_fkey` FOREIGN KEY (`entry_id`) REFERENCES `marks_register_entry`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `marks_register_entry_part` ADD CONSTRAINT `marks_register_entry_part_exam_assign_part_id_fkey` FOREIGN KEY (`exam_assign_part_id`) REFERENCES `exam_assign_part`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
