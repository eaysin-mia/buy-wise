export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { registerCourseEventHandlers } =
      await import("@/modules/courses/events/on-course-published.event")
    registerCourseEventHandlers()
  }
}
