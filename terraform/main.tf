resource "azurerm_resource_group" "centrallog" {
  name     = "centrallog-rg"
  location = "Southeast Asia"

  tags = {
    Project     = "CentralLog"
    Environment = "Development"
    ManagedBy   = "Terraform"
  }
}
