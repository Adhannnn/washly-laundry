package handlers

import (
	"encoding/json"
	"net/http"

	"github.com/Adhannnn/washly-laundry/server/internal/database"
	"github.com/Adhannnn/washly-laundry/server/internal/models"
	"github.com/Adhannnn/washly-laundry/server/internal/utils"
)

type PricingHandler struct {
	DB *database.DB
}

func NewPricingHandler(db *database.DB) *PricingHandler {
	return &PricingHandler{DB: db}
}

// GetPricing retrieves pricing configuration (compatibility endpoint for frontend)
func (h *PricingHandler) GetPricing(w http.ResponseWriter, r *http.Request) {
	var p models.PricingConfig
	err := h.DB.Pool.QueryRow(r.Context(), `
		SELECT id, wash_iron_per_kg, wash_dry_per_kg, wash_wet_per_kg, iron_only_per_kg,
		       bedcover_small, bedcover_large, blanket, express_surcharge_per_kg,
		       shop_soap_fee_per_kg, perfume_extra_fee_per_kg, pickup_delivery_fee, min_weight_kg, updated_at
		FROM pricing_config WHERE id = 'default'
	`).Scan(
		&p.ID, &p.WashIronPerKg, &p.WashDryPerKg, &p.WashWetPerKg, &p.IronOnlyPerKg,
		&p.BedcoverSmall, &p.BedcoverLarge, &p.Blanket, &p.ExpressSurchargePerKg,
		&p.ShopSoapFeePerKg, &p.PerfumeExtraFeePerKg, &p.PickupDeliveryFee, &p.MinWeightKg, &p.UpdatedAt,
	)

	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal mengambil konfigurasi tarif.")
		return
	}

	utils.RespondJSON(w, http.StatusOK, p)
}

// UpdatePricing updates pricing configuration (Owner/Admin only)
func (h *PricingHandler) UpdatePricing(w http.ResponseWriter, r *http.Request) {
	var req models.PricingConfig
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.RespondError(w, http.StatusBadRequest, "Format konfigurasi tarif tidak valid.")
		return
	}

	var p models.PricingConfig
	err := h.DB.Pool.QueryRow(r.Context(), `
		INSERT INTO pricing_config (
			id, wash_iron_per_kg, wash_dry_per_kg, wash_wet_per_kg, iron_only_per_kg,
			bedcover_small, bedcover_large, blanket, express_surcharge_per_kg,
			shop_soap_fee_per_kg, perfume_extra_fee_per_kg, pickup_delivery_fee, min_weight_kg, updated_at
		) VALUES (
			'default', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW()
		) ON CONFLICT (id) DO UPDATE SET
			wash_iron_per_kg = EXCLUDED.wash_iron_per_kg,
			wash_dry_per_kg = EXCLUDED.wash_dry_per_kg,
			wash_wet_per_kg = EXCLUDED.wash_wet_per_kg,
			iron_only_per_kg = EXCLUDED.iron_only_per_kg,
			bedcover_small = EXCLUDED.bedcover_small,
			bedcover_large = EXCLUDED.bedcover_large,
			blanket = EXCLUDED.blanket,
			express_surcharge_per_kg = EXCLUDED.express_surcharge_per_kg,
			shop_soap_fee_per_kg = EXCLUDED.shop_soap_fee_per_kg,
			perfume_extra_fee_per_kg = EXCLUDED.perfume_extra_fee_per_kg,
			pickup_delivery_fee = EXCLUDED.pickup_delivery_fee,
			min_weight_kg = EXCLUDED.min_weight_kg,
			updated_at = NOW()
		RETURNING id, wash_iron_per_kg, wash_dry_per_kg, wash_wet_per_kg, iron_only_per_kg,
		          bedcover_small, bedcover_large, blanket, express_surcharge_per_kg,
		          shop_soap_fee_per_kg, perfume_extra_fee_per_kg, pickup_delivery_fee, min_weight_kg, updated_at
	`,
		req.WashIronPerKg, req.WashDryPerKg, req.WashWetPerKg, req.IronOnlyPerKg,
		req.BedcoverSmall, req.BedcoverLarge, req.Blanket, req.ExpressSurchargePerKg,
		req.ShopSoapFeePerKg, req.PerfumeExtraFeePerKg, req.PickupDeliveryFee, req.MinWeightKg,
	).Scan(
		&p.ID, &p.WashIronPerKg, &p.WashDryPerKg, &p.WashWetPerKg, &p.IronOnlyPerKg,
		&p.BedcoverSmall, &p.BedcoverLarge, &p.Blanket, &p.ExpressSurchargePerKg,
		&p.ShopSoapFeePerKg, &p.PerfumeExtraFeePerKg, &p.PickupDeliveryFee, &p.MinWeightKg, &p.UpdatedAt,
	)

	if err != nil {
		utils.RespondError(w, http.StatusInternalServerError, "Gagal memperbarui konfigurasi tarif.")
		return
	}

	utils.RespondJSON(w, http.StatusOK, p)
}
