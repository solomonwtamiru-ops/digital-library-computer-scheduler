import java.time.LocalTime;
import model.GeneralPc;
import model.SpecializedStation;
import model.WorkstationStatus;

public class EdgeCaseBoundaryTest {

    public static void main(String[] args) {
        int passed = 0;
        int failed = 0;

        try {
            GeneralPc pc = new GeneralPc("PC-TEST-01", "Digital Library", "Zone A", WorkstationStatus.AVAILABLE);
            int peakCap = pc.getMaxAllowedMinutes(LocalTime.of(10, 0));
            int offPeakCap = pc.getMaxAllowedMinutes(LocalTime.of(18, 30));
            if (peakCap == 90 && offPeakCap == 120) {
                passed++;
            } else {
                failed++;
                System.err.println("FAIL: GeneralPc duration caps unexpected: peak=" + peakCap + ", offPeak=" + offPeakCap);
            }

            SpecializedStation gpuStation = new SpecializedStation(
                "SP-TEST-01",
                "Digital Library",
                "CAD Lab",
                WorkstationStatus.AVAILABLE,
                "RTX-A4000"
            );
            int specCap = gpuStation.getMaxAllowedMinutes(LocalTime.of(11, 0));
            if (specCap == 180 && "RTX-A4000".equals(gpuStation.getGpuTier())) {
                passed++;
            } else {
                failed++;
                System.err.println("FAIL: SpecializedStation cap or GPU tier unexpected");
            }
        } catch (Throwable t) {
            failed++;
            System.err.println("FAIL: Exception during boundary checks: " + t.getMessage());
        }

        System.out.println("EdgeCaseBoundaryTest finished. Passed: " + passed + ", Failed: " + failed);
        if (failed > 0) {
            System.exit(1);
        }
    }
}
