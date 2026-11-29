import { courseController } from "@/modules/courses/controllers/course.controller"

export async function GET(req: Request) {
  return courseController.list(req)
}

export async function POST(req: Request) {
  return courseController.create(req)
}
