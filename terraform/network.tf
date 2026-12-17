resource "azurerm_virtual_network" "centrallog" {
  name                = "${var.name_prefix}-vnet"
  location            = var.location
  resource_group_name = local.rg_name
  address_space       = [var.vnet_address_space]
  tags                = var.tags
}

resource "azurerm_subnet" "app" {
  name                 = "${var.name_prefix}-app-subnet"
  resource_group_name  = local.rg_name
  virtual_network_name = azurerm_virtual_network.centrallog.name
  address_prefixes     = [var.subnet_address_prefix]
}

# Standard SKU, static, non-zonal.
resource "azurerm_public_ip" "vm" {
  name                = "${var.name_prefix}-vm-pip"
  location            = var.location
  resource_group_name = local.rg_name
  allocation_method   = "Static"
  sku                 = "Standard"
  tags                = var.tags
}

resource "azurerm_network_interface" "vm" {
  name                = "${var.name_prefix}-vm-nic"
  location            = var.location
  resource_group_name = local.rg_name
  tags                = var.tags

  ip_configuration {
    name                          = "primary"
    subnet_id                     = azurerm_subnet.app.id
    private_ip_address_allocation = "Dynamic"
    public_ip_address_id          = azurerm_public_ip.vm.id
  }
}
