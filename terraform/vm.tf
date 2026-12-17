locals {
  vm_name = "${var.name_prefix}-vm"

  # Only PUBLIC keys are read here. Private keys never touch Terraform.
  admin_ssh_public_key  = trimspace(file(pathexpand(var.admin_ssh_public_key_path)))
  deploy_ssh_public_key = trimspace(file(pathexpand(var.deploy_ssh_public_key_path)))

  # replace() strips Windows CRLF line endings (git autocrlf) so the
  # scripts written by cloud-init run correctly on Linux.
  cloud_init = replace(templatefile("${path.module}/cloud-init.yaml", {
    admin_username        = var.admin_username
    deploy_username       = var.deploy_username
    deploy_ssh_public_key = local.deploy_ssh_public_key
    app_dir               = var.app_dir
  }), "\r\n", "\n")
}

resource "azurerm_linux_virtual_machine" "app" {
  name                  = local.vm_name
  computer_name         = local.vm_name
  location              = var.location
  resource_group_name   = local.rg_name
  size                  = var.vm_size
  network_interface_ids = [azurerm_network_interface.vm.id]
  tags                  = var.tags

  admin_username                  = var.admin_username
  disable_password_authentication = true

  admin_ssh_key {
    username   = var.admin_username
    public_key = local.admin_ssh_public_key
  }

  # No zone / availability set: regional placement.

  os_disk {
    name                 = "${local.vm_name}-osdisk"
    caching              = "ReadWrite"
    storage_account_type = var.os_disk_storage_type
    disk_size_gb         = var.os_disk_size_gb
  }

  source_image_reference {
    publisher = "Canonical"
    offer     = "ubuntu-24_04-lts"
    sku       = "server"
    version   = "latest"
  }

  custom_data = base64encode(local.cloud_init)

  boot_diagnostics {}

  lifecycle {
    precondition {
      condition     = local.admin_ssh_public_key != local.deploy_ssh_public_key
      error_message = "The admin and Jenkins deploy SSH keys must be different key pairs."
    }
    precondition {
      condition     = can(regex("^ssh-(ed25519|rsa) [A-Za-z0-9+/=]+( .*)?$", local.deploy_ssh_public_key))
      error_message = "deploy_ssh_public_key_path must point to a single OpenSSH PUBLIC key."
    }

    # cloud-init only runs on first boot; editing it later must never force
    # the VM (and the MongoDB data on its disk) to be recreated.
    ignore_changes = [custom_data]
  }
}

# Free daily auto-shutdown (deallocate) to protect Azure for Students credit.
resource "azurerm_dev_test_global_vm_shutdown_schedule" "app" {
  count = var.auto_shutdown_enabled ? 1 : 0

  virtual_machine_id    = azurerm_linux_virtual_machine.app.id
  location              = var.location
  enabled               = true
  daily_recurrence_time = var.auto_shutdown_time
  timezone              = var.auto_shutdown_timezone
  tags                  = var.tags

  notification_settings {
    enabled = false
  }
}
