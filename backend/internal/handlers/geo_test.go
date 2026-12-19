package handlers

import "testing"

func TestHaversineKM_DhakaLandmarks(t *testing.T) {
	// Dhanmondi (23.7461, 90.3742) -> Shahbagh (23.7389, 90.3958) is roughly 2.34 km
	d := HaversineKM(23.7461, 90.3742, 23.7389, 90.3958)
	if d < 2.0 || d > 2.8 {
		t.Fatalf("expected ~2.34 km between Dhanmondi and Shahbagh, got %.2f km", d)
	}
	if HaversineKM(23.7461, 90.3742, 23.7461, 90.3742) != 0 {
		t.Fatal("expected zero distance for identical coordinates")
	}
}
