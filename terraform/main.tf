# Existing resource group (created earlier, location Southeast Asia).
# Read-only data source: Terraform never modifies or deletes it, and no
# Terraform state is needed for it. The VM resources are created inside it
# in var.location (a resource group's location is metadata only).
data "azurerm_resource_group" "centrallog" {
  name = "centrallog-rg"
}

locals {
  rg_name = data.azurerm_resource_group.centrallog.name
}
