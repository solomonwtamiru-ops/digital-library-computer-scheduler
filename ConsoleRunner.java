import java.time.LocalDateTime;
import java.util.Scanner;

public class ConsoleRunner {
    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in);
        System.out.println("=== AegisLab Digital Library Scheduler Console ===");
        System.out.println("1. Show sample station & booking info");
        System.out.println("2. Check time-slot overlap");
        System.out.println("0. Exit");

        while (true) {
            System.out.print("\nChoose an option: ");
            String choice = scanner.nextLine().trim();

            if (choice.equals("0")) {
                System.out.println("Exiting console.");
                break;
            } else if (choice.equals("1")) {
                LocalDateTime start = LocalDateTime.now().plusHours(1);
                LocalDateTime end = start.plusHours(2);
                System.out.println("Sample slot: " + start + " to " + end);
            } else if (choice.equals("2")) {
                LocalDateTime startA = LocalDateTime.of(2026, 11, 30, 10, 0);
                LocalDateTime endA   = LocalDateTime.of(2026, 11, 30, 12, 0);
                LocalDateTime startB = LocalDateTime.of(2026, 11, 30, 11, 0);
                LocalDateTime endB   = LocalDateTime.of(2026, 11, 30, 13, 0);
                boolean overlaps = startA.isBefore(endB) && endA.isAfter(startB);
                System.out.println("Slot A (10:00-12:00) vs Slot B (11:00-13:00) overlap? " + overlaps);
            } else {
                System.out.println("Invalid option. Enter 1, 2, or 0.");
            }
        }
        scanner.close();
    }
}
