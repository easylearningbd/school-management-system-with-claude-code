-- AlterTable
ALTER TABLE `student` ADD COLUMN `department_id` INTEGER NULL;

-- CreateIndex
CREATE INDEX `student_department_id_idx` ON `student`(`department_id`);

-- AddForeignKey
ALTER TABLE `student` ADD CONSTRAINT `student_department_id_fkey` FOREIGN KEY (`department_id`) REFERENCES `department`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
