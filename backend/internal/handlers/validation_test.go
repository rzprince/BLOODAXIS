package handlers

import (
	"net/http/httptest"
	"testing"

	"github.com/rzprince/bloodaxis/backend/internal/auth"
)

// Validation rules live in internal/auth; these tests pin the contract the
// handlers rely on (register / donor profile / request creation).
func TestValidationContract(t *testing.T) {
	if !auth.ValidEmail("donor@bloodaxis.org") || auth.ValidEmail("not-an-email") {
		t.Fatal("email validation contract broken")
	}
	if !auth.ValidBangladeshPhone("+8801711223344") || auth.ValidBangladeshPhone("+8801011223344") {
		t.Fatal("Bangladesh phone validation contract broken")
	}
	if !auth.ValidStrongPassword("StrongPass123") || auth.ValidStrongPassword("onlyletters") {
		t.Fatal("strong password validation contract broken")
	}
	if !validBloodGroups["O+"] || validBloodGroups["X+"] {
		t.Fatal("blood group set contract broken")
	}
	if !validComponents["plasma"] || validComponents["serum"] {
		t.Fatal("component set contract broken")
	}
}

func TestParsePaginationDefaultsAndCaps(t *testing.T) {
	req := httptest.NewRequest("GET", "/api/v1/requests", nil)
	page, size := parsePagination(req)
	if page != 1 || size != 20 {
		t.Fatalf("defaults: got page=%d size=%d, want 1/20", page, size)
	}

	req = httptest.NewRequest("GET", "/api/v1/requests?page=3&page_size=200", nil)
	page, size = parsePagination(req)
	if page != 3 || size != 50 {
		t.Fatalf("cap: got page=%d size=%d, want 3/50", page, size)
	}

	req = httptest.NewRequest("GET", "/api/v1/requests?page=0&page_size=-5", nil)
	page, size = parsePagination(req)
	if page != 1 || size != 20 {
		t.Fatalf("invalid values: got page=%d size=%d, want 1/20", page, size)
	}

	req = httptest.NewRequest("GET", "/api/v1/requests?page=abc&page_size=7", nil)
	page, size = parsePagination(req)
	if page != 1 || size != 7 {
		t.Fatalf("non-numeric page: got page=%d size=%d, want 1/7", page, size)
	}
}

func TestPaginateSlices(t *testing.T) {
	items := []int{1, 2, 3, 4, 5}
	page, total := paginate(items, 2, 2)
	if total != 5 || len(page) != 2 || page[0] != 3 || page[1] != 4 {
		t.Fatalf("paginate page 2 = %v total %d, want [3 4] / 5", page, total)
	}
	page, _ = paginate(items, 3, 2)
	if len(page) != 1 || page[0] != 5 {
		t.Fatalf("paginate last page = %v, want [5]", page)
	}
	page, _ = paginate(items, 4, 2)
	if len(page) != 0 {
		t.Fatalf("paginate beyond end = %v, want []", page)
	}
}
