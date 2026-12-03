output "resource_group_name" {
  description = "CentralLog Azure resource group name"
  value       = azurerm_resource_group.centrallog.name
}

output "resource_group_location" {
  description = "Azure deployment region"
  value       = azurerm_resource_group.centrallog.location
}
