output "resource_group_name" {
  description = "Existing CentralLog resource group (read-only)"
  value       = data.azurerm_resource_group.centrallog.name
}

output "vm_location" {
  description = "Region the VM and network resources are deployed to"
  value       = var.location
}

output "vm_name" {
  description = "Azure VM name"
  value       = azurerm_linux_virtual_machine.app.name
}

output "vm_size" {
  description = "Azure VM size"
  value       = azurerm_linux_virtual_machine.app.size
}

output "vm_public_ip" {
  description = "Static public IP of the VM (AZURE_VM_HOST in Jenkins)"
  value       = azurerm_public_ip.vm.ip_address
}

output "vm_private_ip" {
  description = "Private IP of the VM inside the VNet"
  value       = azurerm_network_interface.vm.private_ip_address
}

output "application_url" {
  description = "Public URL of the CentralLog frontend"
  value       = "http://${azurerm_public_ip.vm.ip_address}/"
}
